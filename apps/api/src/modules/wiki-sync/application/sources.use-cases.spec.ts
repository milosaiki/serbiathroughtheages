import { MAX_ENTITY_SOURCES } from '@srb/contracts';
import { InMemoryContentRepository } from '../../../../test/support/fakes.js';
import { sampleAtlas } from '../../../../test/support/fixtures.js';
import {
  HISTORY_OF_SERBIA_URL,
  InMemoryEntitySourceRepository,
  InMemorySyncSourceRepository,
} from '../../../../test/support/wiki-sync-fakes.js';
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import {
  NotFoundError,
  ValidationError,
} from '../../../shared/errors/domain-errors.js';
import {
  SourceExistsError,
  SourceLimitError,
} from '../domain/wiki-sync.errors.js';
import {
  CreateEntitySourceUseCase,
  CreateSyncSourceUseCase,
  DeleteEntitySourceUseCase,
  DeleteSyncSourceUseCase,
  ListEntitySourcesUseCase,
  ListSyncSourcesUseCase,
  UpdateSyncSourceUseCase,
} from './sources.use-cases.js';

const UNKNOWN_ID = '9b2f6a64-0000-4000-8000-000000000000';

function globalSources() {
  const repo = new InMemorySyncSourceRepository([
    { url: HISTORY_OF_SERBIA_URL, label: 'History of Serbia' },
  ]);
  return {
    repo,
    list: new ListSyncSourcesUseCase(repo),
    create: new CreateSyncSourceUseCase(repo),
    update: new UpdateSyncSourceUseCase(repo),
    remove: new DeleteSyncSourceUseCase(repo),
  };
}

function entitySources() {
  const repo = new InMemoryEntitySourceRepository();
  const getContent = new GetContentUseCase(
    new InMemoryContentRepository(sampleAtlas()),
  );
  return {
    repo,
    list: new ListEntitySourcesUseCase(repo),
    create: new CreateEntitySourceUseCase(getContent, repo),
    remove: new DeleteEntitySourceUseCase(repo),
  };
}

describe('global sync sources', () => {
  it('appends a new source after the last one, with its kind derived from the URL', async () => {
    const s = globalSources();

    const created = await s.create.execute({
      url: 'https://history.example/serbia',
    });

    expect(created).toMatchObject({
      url: 'https://history.example/serbia',
      label: null,
      kind: 'web',
      enabled: true,
      sort: 1,
      lastStatus: null,
    });
    expect((await s.list.execute()).map((x) => [x.kind, x.url])).toEqual([
      ['wikipedia', HISTORY_OF_SERBIA_URL],
      ['web', 'https://history.example/serbia'],
    ]);
  });

  it('rejects a URL that is already a source (409 source_exists)', async () => {
    const s = globalSources();

    const error = await s.create
      .execute({ url: HISTORY_OF_SERBIA_URL, label: 'Again' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SourceExistsError);
    expect(error).toMatchObject({ code: 'source_exists' });
    expect(await s.list.execute()).toHaveLength(1);
  });

  it('updates label, enabled and sort; an empty patch returns the source unchanged', async () => {
    const s = globalSources();
    const [source] = await s.list.execute();

    expect(
      await s.update.execute(source.id, { enabled: false, sort: 3 }),
    ).toMatchObject({ enabled: false, sort: 3, label: 'History of Serbia' });
    expect(await s.update.execute(source.id, { label: null })).toMatchObject({
      label: null,
      enabled: false,
    });
    expect(await s.update.execute(source.id, {})).toMatchObject({
      label: null,
      sort: 3,
    });
  });

  it('update and delete of an unknown id are not found', async () => {
    const s = globalSources();

    await expect(
      s.update.execute(UNKNOWN_ID, { enabled: false }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.remove.execute(UNKNOWN_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('deletes a source', async () => {
    const s = globalSources();
    const [source] = await s.list.execute();

    await s.remove.execute(source.id);

    expect(await s.list.execute()).toEqual([]);
  });
});

describe('per-record sources', () => {
  const nemanja = { entityType: 'people', entityId: 'nemanja' } as const;

  it('adds sources to an existing record, oldest first', async () => {
    const s = entitySources();

    await s.create.execute(nemanja, {
      url: 'https://history.example/nemanja',
      label: 'Biography',
    });
    await s.create.execute(nemanja, {
      url: 'https://en.wikipedia.org/wiki/Simeon_the_Myrrh-streaming',
    });

    expect(
      (await s.list.execute(nemanja)).map((x) => [x.kind, x.label]),
    ).toEqual([
      ['web', 'Biography'],
      ['wikipedia', null],
    ]);
    expect(
      await s.list.execute({ entityType: 'people', entityId: 'sava' }),
    ).toEqual([]);
  });

  it('is not found for a record that does not exist', async () => {
    const s = entitySources();

    await expect(
      s.create.execute(
        { entityType: 'people', entityId: 'nobody' },
        { url: 'https://history.example/nobody' },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(s.repo.rows).toEqual([]);
  });

  it('rejects a URL the record already has (409 source_exists), but allows it on another record', async () => {
    const s = entitySources();
    const url = 'https://history.example/nemanja';
    await s.create.execute(nemanja, { url });

    await expect(s.create.execute(nemanja, { url })).rejects.toBeInstanceOf(
      SourceExistsError,
    );
    await expect(
      s.create.execute({ entityType: 'people', entityId: 'sava' }, { url }),
    ).resolves.toMatchObject({ entityId: 'sava', url });
  });

  it(`rejects source number ${MAX_ENTITY_SOURCES + 1} (400 source_limit)`, async () => {
    const s = entitySources();
    for (let i = 0; i < MAX_ENTITY_SOURCES; i += 1) {
      await s.create.execute(nemanja, {
        url: `https://history.example/nemanja/${i}`,
      });
    }

    const error = await s.create
      .execute(nemanja, { url: 'https://history.example/nemanja/extra' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SourceLimitError);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({ code: 'source_limit' });
    expect(await s.repo.count(nemanja)).toBe(MAX_ENTITY_SOURCES);
  });

  it('concurrent adds past the limit: exactly one fills the last slot, the rest get source_limit', async () => {
    const s = entitySources();
    for (let i = 0; i < MAX_ENTITY_SOURCES - 1; i += 1) {
      await s.create.execute(nemanja, {
        url: `https://history.example/nemanja/${i}`,
      });
    }

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        s.create.execute(nemanja, {
          url: `https://history.example/nemanja/race-${i}`,
        }),
      ),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(4);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(SourceLimitError);
    }
    expect(await s.repo.count(nemanja)).toBe(MAX_ENTITY_SOURCES);
  });

  it("deletes a record's source; an unknown id, or another record's, is not found", async () => {
    const s = entitySources();
    const source = await s.create.execute(nemanja, {
      url: 'https://history.example/nemanja',
    });

    await expect(
      s.remove.execute({ entityType: 'people', entityId: 'sava' }, source.id),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.remove.execute(nemanja, UNKNOWN_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    );

    await s.remove.execute(nemanja, source.id);
    expect(await s.list.execute(nemanja)).toEqual([]);
  });
});
