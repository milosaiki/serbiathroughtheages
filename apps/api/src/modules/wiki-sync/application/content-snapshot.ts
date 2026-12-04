// The curated content the pipeline reads, loaded through the content module's use case.
import type {
  Battle,
  City,
  DynastyTree,
  Era,
  Person,
  Place,
  SyncEntityType,
} from '@srb/contracts';
import { ListContentUseCase } from '../../content/application/list-content.use-case.js';
import type { FieldTarget } from '../domain/content-fields.js';
import { type DiffableEntity, parseLife } from '../domain/field-diff.js';
import type { MatchSubject, YearSpan } from '../domain/matching.js';
import { type EntityRef, KIND_OF, refKey } from '../domain/sync-entity.js';

export type ContentSnapshot = {
  readonly eras: readonly Era[];
  readonly people: readonly Person[];
  readonly battles: readonly Battle[];
  readonly dynasties: readonly DynastyTree[];
  readonly cities: readonly City[];
  readonly places: readonly Place[];
};

export async function loadSnapshot(
  list: ListContentUseCase,
): Promise<ContentSnapshot> {
  const [eras, people, battles, dynasties, cities, places] = await Promise.all([
    list.execute('eras'),
    list.execute('people'),
    list.execute('battles'),
    list.execute('dynasties'),
    list.execute('cities'),
    list.execute('places'),
  ]);
  return { eras, people, battles, dynasties, cities, places };
}

export type SnapshotEntity = {
  readonly ref: EntityRef;
  readonly subject: MatchSubject;
  readonly diffable: DiffableEntity;
  /** The years the record covers, to pick the coat of arms / flag of the right period. */
  readonly span: YearSpan | null;
};

function entry(
  entityType: SyncEntityType,
  id: string,
  name: string,
  years: YearSpan | null,
  diffable: DiffableEntity,
  span: YearSpan | null = years,
): SnapshotEntity {
  return {
    ref: { entityType, entityId: id },
    subject: { kind: KIND_OF[entityType], name, years },
    diffable,
    span,
  };
}

/** A ruler's reign (first to last range), else the life label's birth–death years when both are known. */
export function personSpan(person: Person): YearSpan | null {
  if (person.reignRanges.length > 0) {
    return {
      from: Math.min(...person.reignRanges.map(([from]) => from)),
      to: Math.max(...person.reignRanges.map(([, to]) => to)),
    };
  }
  const { birth, death } = parseLife(person.life);
  return birth && death && birth.year <= death.year
    ? { from: birth.year, to: death.year }
    : null;
}

/** Every linkable record, in a stable order, with what the matcher and the differ need. */
export function snapshotEntities(snapshot: ContentSnapshot): SnapshotEntity[] {
  return [
    ...snapshot.eras.map((e) =>
      entry('eras', e.id, e.name, { from: e.startYear, to: e.endYear }, { entityType: 'eras' }),
    ),
    ...snapshot.people.map((p) =>
      entry(
        'people',
        p.id,
        p.name,
        null,
        { entityType: 'people', nameCyr: p.nameCyr, life: p.life },
        personSpan(p),
      ),
    ),
    ...snapshot.battles.map((b) =>
      entry('battles', b.id, b.name, { from: b.year, to: b.year }, {
        entityType: 'battles',
        year: b.year,
        lon: b.lon,
        lat: b.lat,
      }),
    ),
    ...snapshot.dynasties.map((d) =>
      entry('dynasties', d.id, d.name, null, { entityType: 'dynasties' }),
    ),
    ...snapshot.cities.map((c) =>
      entry('cities', c.id, c.name, null, {
        entityType: 'cities',
        lon: c.lon,
        lat: c.lat,
      }),
    ),
    ...snapshot.places.map((p) =>
      entry(
        'places',
        p.id,
        p.name,
        null,
        { entityType: 'places', lon: p.lon, lat: p.lat },
        { from: p.fromYear, to: p.toYear },
      ),
    ),
  ];
}

export function indexByRef(
  entities: readonly SnapshotEntity[],
): Map<string, SnapshotEntity> {
  return new Map(entities.map((e) => [refKey(e.ref), e]));
}

function byId<T extends { readonly id: string }>(
  items: readonly T[],
  id: string,
): T | undefined {
  return items.find((item) => item.id === id);
}

/** The record itself (for its current field values), or null when it is not in the snapshot. */
export function snapshotTarget(
  snapshot: ContentSnapshot,
  ref: EntityRef,
): FieldTarget | null {
  const { entityId } = ref;
  switch (ref.entityType) {
    case 'eras': {
      const entity = byId(snapshot.eras, entityId);
      return entity ? { entityType: 'eras', entity } : null;
    }
    case 'people': {
      const entity = byId(snapshot.people, entityId);
      return entity ? { entityType: 'people', entity } : null;
    }
    case 'battles': {
      const entity = byId(snapshot.battles, entityId);
      return entity ? { entityType: 'battles', entity } : null;
    }
    case 'dynasties': {
      const entity = byId(snapshot.dynasties, entityId);
      return entity ? { entityType: 'dynasties', entity } : null;
    }
    case 'cities': {
      const entity = byId(snapshot.cities, entityId);
      return entity ? { entityType: 'cities', entity } : null;
    }
    case 'places': {
      const entity = byId(snapshot.places, entityId);
      return entity ? { entityType: 'places', entity } : null;
    }
  }
}
