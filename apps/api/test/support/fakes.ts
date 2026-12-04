// In-memory adapters for the ports. Used by the unit tests (with `new`) and bound into the e2e app.
import type { Atlas } from '@srb/contracts';
import { AtlasReader } from '../../src/modules/atlas/application/atlas-reader.port.js';
import {
  type AtlasMediaRow,
  toAtlasImages,
} from '../../src/modules/atlas/domain/atlas-images.js';
import type { AdminUser } from '../../src/modules/auth/domain/admin-user.js';
import { AdminUserRepository } from '../../src/modules/auth/domain/auth.ports.js';
import {
  type ContentChange,
  ContentChangedNotifier,
} from '../../src/modules/content/domain/content-changed.notifier.js';
import { ContentDeletionHook } from '../../src/modules/content/domain/content-deletion.hook.js';
import { ContentRepository } from '../../src/modules/content/domain/content.repository.js';
import type {
  Entity,
  EntityMap,
  ReferenceTarget,
  Resource,
} from '../../src/modules/content/domain/content.types.js';
import { DatabaseProbe } from '../../src/modules/health/domain/database.probe.js';

type Stores = { [R in Resource]: Map<string, Entity<R>> };

function byKeys<T>(
  ...keys: ((item: T) => number | string)[]
): (a: T, b: T) => number {
  return (a, b) => {
    for (const key of keys) {
      const left = key(a);
      const right = key(b);
      if (left < right) {
        return -1;
      }
      if (left > right) {
        return 1;
      }
    }
    return 0;
  };
}

const ORDER: { [R in Resource]: (a: Entity<R>, b: Entity<R>) => number } = {
  eras: byKeys((e) => e.sort),
  people: byKeys((p) => p.id),
  battles: byKeys(
    (b) => b.year,
    (b) => b.id,
  ),
  reigns: byKeys((r) => r.sort),
  dynasties: byKeys((d) => d.sort),
  cities: byKeys((c) => c.id),
  places: byKeys(
    (p) => p.fromYear,
    (p) => p.id,
  ),
};

function store<R extends Resource>(
  items: readonly EntityMap[R][],
): Map<string, Entity<R>> {
  return new Map(items.map((item) => [item.id, structuredClone(item)]));
}

export class InMemoryContentRepository extends ContentRepository {
  private readonly stores: Stores;

  constructor(seed: Atlas) {
    super();
    this.stores = {
      eras: store<'eras'>(seed.eras),
      people: store<'people'>(seed.people),
      battles: store<'battles'>(seed.battles),
      reigns: store<'reigns'>(seed.reigns),
      dynasties: store<'dynasties'>(seed.dynasties),
      cities: store<'cities'>(seed.cities),
      places: store<'places'>(seed.places),
    };
  }

  list<R extends Resource>(resource: R): Promise<Entity<R>[]> {
    const items = [...this.storeOf(resource).values()].map((item) =>
      structuredClone(item),
    );
    return Promise.resolve(items.sort(ORDER[resource]));
  }

  findById<R extends Resource>(
    resource: R,
    id: string,
  ): Promise<Entity<R> | null> {
    const item = this.storeOf(resource).get(id);
    return Promise.resolve(item ? structuredClone(item) : null);
  }

  existingIds(
    resource: ReferenceTarget,
    ids: readonly string[],
  ): Promise<Set<string>> {
    const known = this.storeOf(resource);
    return Promise.resolve(new Set(ids.filter((id) => known.has(id))));
  }

  create<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>> {
    this.storeOf(resource).set(entity.id, structuredClone(entity));
    return Promise.resolve(structuredClone(entity));
  }

  update<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>> {
    return this.create(resource, entity);
  }

  delete(resource: Resource, id: string): Promise<void> {
    this.storeOf(resource).delete(id);
    return Promise.resolve();
  }

  private storeOf<R extends Resource>(resource: R): Map<string, Entity<R>> {
    return this.stores[resource];
  }
}

export class RecordingNotifier extends ContentChangedNotifier {
  readonly changes: ContentChange[] = [];

  contentChanged(change: ContentChange): void {
    this.changes.push(change);
  }
}

export class RecordingDeletionHook extends ContentDeletionHook {
  readonly deleted: { resource: Resource; id: string }[] = [];

  contentDeleted(resource: Resource, id: string): Promise<void> {
    this.deleted.push({ resource, id });
    return Promise.resolve();
  }
}

/** Builds the atlas from the in-memory content repository, like the Prisma reader does from Postgres. */
/** The atlas over the content fake, with images from a media fake's rows when given (wiki-sync's). */
export class RepositoryAtlasReader extends AtlasReader {
  reads = 0;

  constructor(
    private readonly content: ContentRepository,
    private readonly media: { readonly rows: readonly AtlasMediaRow[] } = {
      rows: [],
    },
  ) {
    super();
  }

  async read(): Promise<Atlas> {
    this.reads += 1;
    const [eras, people, battles, reigns, dynasties, cities, places] =
      await Promise.all([
        this.content.list('eras'),
        this.content.list('people'),
        this.content.list('battles'),
        this.content.list('reigns'),
        this.content.list('dynasties'),
        this.content.list('cities'),
        this.content.list('places'),
      ]);
    const records = {
      eras,
      people,
      battles,
      reigns,
      dynasties,
      cities,
      places,
    };
    return { ...records, images: toAtlasImages(this.media.rows, records) };
  }
}

export class InMemoryAdminUserRepository extends AdminUserRepository {
  constructor(private readonly users: AdminUser[] = []) {
    super();
  }

  findByEmail(email: string): Promise<AdminUser | null> {
    return Promise.resolve(
      this.users.find((user) => user.email === email) ?? null,
    );
  }

  findById(id: string): Promise<AdminUser | null> {
    return Promise.resolve(this.users.find((user) => user.id === id) ?? null);
  }
}

export class FakeDatabaseProbe extends DatabaseProbe {
  healthy = true;

  ping(): Promise<void> {
    return this.healthy
      ? Promise.resolve()
      : Promise.reject(new Error('connection refused'));
  }
}
