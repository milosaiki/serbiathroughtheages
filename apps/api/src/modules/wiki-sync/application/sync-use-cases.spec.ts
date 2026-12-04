// Trigger / recovery / listing / wiki links / media / clean-up use cases over fakes.
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import { syncHarness } from '../../../../test/support/wiki-sync-harness.js';
import {
  gate,
  InMemoryEntitySourceRepository,
} from '../../../../test/support/wiki-sync-fakes.js';
import { testConfig } from '../../../../test/support/wiki-sync-fixtures.js';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../../shared/errors/domain-errors.js';
import { linkFingerprint } from '../domain/fingerprint.js';
import type { NewSuggestion } from '../domain/suggestion.js';
import { CleanUpDeletedEntityUseCase } from './clean-up-deleted-entity.use-case.js';
import {
  decodeCursor,
  encodeCursor,
  ListSuggestionsUseCase,
} from './list-suggestions.use-case.js';
import { UpdateMediaUseCase } from './media.use-cases.js';
import { RecoverStaleRunsUseCase } from './recover-stale-runs.use-case.js';
import { TriggerSyncUseCase } from './trigger-sync.use-case.js';
import {
  DeleteWikiLinkUseCase,
  SetWikiLinkUseCase,
} from './wiki-link.use-cases.js';

describe('TriggerSyncUseCase', () => {
  it('returns the running run at once, then 409 (sync_running) until it finishes', async () => {
    const h = syncHarness();
    const hold = gate();
    h.wikipedia.articleGate = hold.promise;

    const run = await h.trigger.execute({
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
    });
    expect(run).toMatchObject({
      status: 'running',
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      llmEnabled: false,
    });

    const error = await h.trigger
      .execute({ trigger: 'manual', triggeredBy: 'admin@example.com' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).code).toBe('sync_running');

    hold.open();
    await h.trigger.whenIdle();
    expect((await h.runs.findById(run.id))?.status).toBe('succeeded');
    expect(h.lock.held).toBe(false);
  });

  it('fails an orphaned running row found while holding the lock', async () => {
    const h = syncHarness();
    const orphan = await h.runs.create({
      trigger: 'schedule',
      triggeredBy: null,
      llmEnabled: false,
      scope: null,
    });

    await h.trigger.execute({
      trigger: 'manual',
      triggeredBy: 'a@example.com',
    });
    await h.trigger.whenIdle();

    expect(await h.runs.findById(orphan.id)).toMatchObject({
      status: 'failed',
      error: 'interrupted',
    });
  });

  it('503 when no User-Agent is configured', async () => {
    const h = syncHarness();
    const trigger = new TriggerSyncUseCase(
      testConfig({ userAgent: null }),
      h.lock,
      h.runs,
      h.runSync,
      h.runEntitySync,
      h.getContent,
      h.extractor,
      h.log,
    );
    await expect(
      trigger.execute({ trigger: 'manual', triggeredBy: null }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('a per-record run records its scope and runs only that record; others wait (sync_running)', async () => {
    const h = syncHarness({ llm: true });
    const hold = gate();
    h.wikipedia.articleGate = hold.promise;
    // Linked, so the run goes straight to the record's article (held open by the gate).
    await h.links.save({
      entityType: 'people',
      entityId: 'nemanja',
      wikipediaTitle: 'Stefan Nemanja',
      wikidataId: 'Q1',
      method: 'exact',
      lastSyncedAt: null,
    });

    const scope = { entityType: 'people', entityId: 'nemanja' } as const;
    const run = await h.trigger.execute({
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      scope,
    });
    expect(run).toMatchObject({ status: 'running', scope });

    for (const next of [{ scope }, {}]) {
      const error = await h.trigger
        .execute({ trigger: 'manual', triggeredBy: 'a@example.com', ...next })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictError);
      expect((error as ConflictError).code).toBe('sync_running');
    }

    hold.open();
    await h.trigger.whenIdle();
    expect((await h.runs.findById(run.id))?.status).toBe('succeeded');
    expect(h.lock.held).toBe(false);
    // Only this record's article was read, not the global sources.
    expect(h.wikipedia.articleCalls).toEqual(['Stefan Nemanja']);
    expect([...h.links.rows.values()].map((l) => l.entityId)).toEqual([
      'nemanja',
    ]);
  });

  it('404 for an unknown record, before taking the lock or creating a run', async () => {
    const h = syncHarness();
    const handle = await h.lock.tryAcquire();
    // Even while another run holds the lock, a missing record is a 404, not a 409.
    await expect(
      h.trigger.execute({
        trigger: 'manual',
        triggeredBy: 'admin@example.com',
        scope: { entityType: 'people', entityId: 'nobody' },
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await handle?.release();
    expect(h.runs.rows.size).toBe(0);
    expect(h.lock.held).toBe(false);
  });
});

describe('RecoverStaleRunsUseCase', () => {
  it('fails running rows older than WIKI_SYNC_STALE_MINUTES, but not while a live run holds the lock', async () => {
    const h = syncHarness();
    const stale = await h.runs.create({
      trigger: 'schedule',
      triggeredBy: null,
      llmEnabled: false,
      scope: null,
    });
    const recover = new RecoverStaleRunsUseCase(h.config, h.lock, h.runs);
    const startedAt = Date.parse(stale.startedAt);

    expect(await recover.execute(new Date(startedAt + 30 * 60_000))).toBe(0); // 30 min: not stale yet
    const handle = await h.lock.tryAcquire();
    expect(await recover.execute(new Date(startedAt + 90 * 60_000))).toBe(0); // lock held elsewhere
    await handle?.release();
    expect(await recover.execute(new Date(startedAt + 90 * 60_000))).toBe(1);
    expect(await h.runs.findById(stale.id)).toMatchObject({
      status: 'failed',
      error: 'interrupted',
    });
  });
});

function linkSuggestion(entityId: string): NewSuggestion {
  return {
    kind: 'link',
    origin: 'wikidata',
    entityType: 'people',
    entityId,
    proposal: {
      wikipediaTitle: entityId,
      wikidataId: null,
      url: `https://en.wikipedia.org/wiki/${entityId}`,
    },
    sourceUrl: `https://en.wikipedia.org/wiki/${entityId}`,
    evidence: null,
    fingerprint: linkFingerprint('people', entityId, entityId),
  };
}

describe('ListSuggestionsUseCase', () => {
  it('pages with a keyset cursor (ties on created_at broken by id) and a global pendingTotal', async () => {
    const h = syncHarness();
    const run = await h.runs.create({
      trigger: 'manual',
      triggeredBy: null,
      llmEnabled: false,
      scope: null,
    });
    await h.suggestions.insertMany(run.id, ['a', 'b', 'c'].map(linkSuggestion)); // same created_at
    await h.suggestions.insertMany(run.id, ['d', 'e'].map(linkSuggestion));
    const list = new ListSuggestionsUseCase(h.suggestions);

    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list.execute({ status: 'pending', limit: 2, cursor });
      expect(page.pendingTotal).toBe(5);
      seen.push(...page.items.map((s) => s.entityId ?? ''));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    expect(seen.slice(0, 2).sort()).toEqual(['d', 'e']); // newest batch first
    expect([...seen].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    const filtered = await list.execute({
      status: 'pending',
      limit: 50,
      entityId: 'a',
    });
    expect(filtered.items).toHaveLength(1);
    expect(filtered.pendingTotal).toBe(5); // not filtered
  });

  it('round-trips cursors and rejects garbage', () => {
    const cursor = {
      createdAt: '2026-11-15T10:00:00.001Z',
      id: '9b2f6a64-0000-4000-8000-000000000000',
    };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(() => decodeCursor('not-a-cursor')).toThrow(ValidationError);
  });
});

describe('wiki link use cases', () => {
  function setLink(h: ReturnType<typeof syncHarness>) {
    return new SetWikiLinkUseCase(
      h.config,
      new GetContentUseCase(h.content),
      h.wikipedia,
      h.links,
      h.media,
      h.suggestions,
      h.publicAtlas,
    );
  }

  it('PUT resolves the title live and pins it (method admin)', async () => {
    const h = syncHarness();
    h.wikipedia.pages.set('Studenica', {
      title: 'Studenica Monastery',
      wikidataId: 'Q7',
    });
    const link = await setLink(h).execute(
      { entityType: 'places', entityId: 'studenica' },
      'Studenica',
    );
    expect(link).toEqual({
      entityType: 'places',
      entityId: 'studenica',
      wikipediaTitle: 'Studenica Monastery',
      wikidataId: 'Q7',
      url: 'https://en.wikipedia.org/wiki/Studenica_Monastery',
      method: 'admin',
      lastSyncedAt: null,
    });
  });

  it('PUT is 400 when the page does not exist', async () => {
    const h = syncHarness();
    const error = await setLink(h)
      .execute({ entityType: 'places', entityId: 'studenica' }, 'No such page')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).issues[0].path).toBe('wikipediaTitle');
  });

  it('DELETE drops the link and its visible images, keeping hidden ones', async () => {
    const h = syncHarness();
    await h.run();
    const ref = { entityType: 'people' as const, entityId: 'nemanja' };
    await h.media.insertMissing([
      {
        ...h.media.rows[0],
        file: 'Second.jpg',
        entityType: 'people',
        entityId: 'nemanja',
      },
    ]);
    const [first] = await h.media.listFor(ref);
    await h.media.setHidden(first.id, true);
    const refreshes = h.publicAtlas.refreshes;

    await new DeleteWikiLinkUseCase(h.links, h.media, h.publicAtlas).execute(
      ref,
    );

    expect(await h.links.find(ref)).toBeNull();
    expect((await h.media.listFor(ref)).map((m) => m.hidden)).toEqual([true]);
    // A visible image left the public atlas.
    expect(h.publicAtlas.refreshes).toBe(refreshes + 1);
  });

  it('DELETE of a link without visible images does not refresh the atlas', async () => {
    const h = syncHarness();
    await h.run();
    const ref = { entityType: 'people' as const, entityId: 'sava' };
    const refreshes = h.publicAtlas.refreshes;

    await new DeleteWikiLinkUseCase(h.links, h.media, h.publicAtlas).execute(
      ref,
    );

    expect(await h.links.find(ref)).toBeNull();
    expect(h.publicAtlas.refreshes).toBe(refreshes);
  });

  it('PUT to a different page drops visible images and refreshes the atlas', async () => {
    const h = syncHarness();
    await h.run();
    const ref = { entityType: 'people' as const, entityId: 'nemanja' };
    h.wikipedia.pages.set('Stefan Nemanja (disambiguation test)', {
      title: 'Simeon the Myrrh-streaming',
      wikidataId: 'Q11',
    });
    const refreshes = h.publicAtlas.refreshes;

    await setLink(h).execute(ref, 'Stefan Nemanja (disambiguation test)');

    expect(await h.media.listFor(ref)).toEqual([]);
    expect(h.publicAtlas.refreshes).toBe(refreshes + 1);
  });
});

describe('UpdateMediaUseCase', () => {
  it('hides an image and refreshes the public atlas; 404 for an unknown id', async () => {
    const h = syncHarness();
    await h.run();
    const update = new UpdateMediaUseCase(h.media, h.publicAtlas);
    const refreshes = h.publicAtlas.refreshes;

    const hidden = await update.execute(h.media.rows[0].id, true);

    expect(hidden.hidden).toBe(true);
    expect(h.publicAtlas.refreshes).toBe(refreshes + 1);
    await expect(
      update.execute('9b2f6a64-0000-4000-8000-000000000000', true),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(h.publicAtlas.refreshes).toBe(refreshes + 1);
  });
});

describe('CleanUpDeletedEntityUseCase', () => {
  it('removes the link, all media, extra sources and pending suggestions of a deleted entity', async () => {
    const h = syncHarness();
    await h.run();
    const entitySources = new InMemoryEntitySourceRepository();
    const ras = { entityType: 'cities', entityId: 'ras' } as const;
    await entitySources.create(ras, {
      url: 'https://history.example/ras',
      label: null,
    });
    await entitySources.create(
      { entityType: 'cities', entityId: 'belgrade' },
      { url: 'https://history.example/belgrade', label: null },
    );
    const cleanUp = new CleanUpDeletedEntityUseCase(
      h.links,
      h.media,
      h.suggestions,
      entitySources,
    );

    await cleanUp.execute('cities', 'ras');
    await cleanUp.execute('reigns', 'anything'); // not linkable: no-op

    expect(
      await h.links.find({ entityType: 'cities', entityId: 'ras' }),
    ).toBeNull();
    expect(h.suggestions.all().some((s) => s.entityId === 'ras')).toBe(false);
    expect(h.media.rows.some((m) => m.entityId === 'ras')).toBe(false);
    expect(await entitySources.count(ras)).toBe(0);
    expect(entitySources.rows.map((r) => r.entityId)).toEqual(['belgrade']);
  });
});
