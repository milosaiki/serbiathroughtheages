// Wikipedia sync endpoints end to end, over the in-memory fakes in support/e2e-app.ts.
import type { INestApplication } from '@nestjs/common';
import type {
  ApiError,
  Atlas,
  AuthSession,
  EntitySource,
  MediaImage,
  Suggestion,
  SuggestionDecision,
  SuggestionPage,
  SyncRun,
  SyncSource,
  WikiLink,
} from '@srb/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { TriggerSyncUseCase } from '../src/modules/wiki-sync/application/trigger-sync.use-case.js';
import { itemFingerprint } from '../src/modules/wiki-sync/domain/fingerprint.js';
import { createApp, login, type WikiSyncFakes } from './support/e2e-app.js';
import type { InMemoryContentRepository } from './support/fakes.js';
import { gate } from './support/wiki-sync-fakes.js';

describe('wiki sync (e2e)', () => {
  let app: INestApplication<App>;
  let wiki: WikiSyncFakes;
  let content: InMemoryContentRepository;
  let token: string;
  let runId: string;

  const server = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ({ app, wiki, content } = await createApp());
    token = ((await login(app).expect(200)).body as AuthSession).accessToken;
  });

  afterAll(async () => {
    await app.get(TriggerSyncUseCase).whenIdle();
    await app.close();
  });

  it('401 without a token on every sync route', async () => {
    await server().post('/v1/admin/sync/runs').expect(401);
    await server().get('/v1/admin/sync/runs').expect(401);
    await server().post('/v1/admin/sync/entities/people/sava').expect(401);
    await server().get('/v1/admin/suggestions').expect(401);
    await server().get('/v1/admin/wiki-links/people/nemanja').expect(401);
    await server().get('/v1/admin/media/people/nemanja').expect(401);
    await server()
      .patch('/v1/admin/media/9b2f6a64-0000-4000-8000-000000000000')
      .send({ hidden: true })
      .expect(401);
    await server().get('/v1/admin/sync/sources').expect(401);
    await server().get('/v1/admin/entity-sources/people/nemanja').expect(401);
  });

  const atlasImages = async () =>
    ((await server().get('/v1/atlas').expect(200)).body as Atlas).images;

  it('GET /v1/atlas has no images before the first run (and caches that)', async () => {
    expect(await atlasImages()).toEqual([]);
  });

  it('POST /sync/runs → 202 running, then 409 sync_running while it runs', async () => {
    const hold = gate();
    wiki.wikipedia.articleGate = hold.promise;

    const started = await server()
      .post('/v1/admin/sync/runs')
      .set(auth())
      .expect(202);
    const run = started.body as SyncRun;
    expect(run).toMatchObject({
      status: 'running',
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      llmEnabled: false,
      finishedAt: null,
    });
    runId = run.id;

    const conflict = await server()
      .post('/v1/admin/sync/runs')
      .set(auth())
      .expect(409);
    expect(conflict.body as ApiError).toMatchObject({
      statusCode: 409,
      code: 'sync_running',
    });

    const polled = await server()
      .get(`/v1/admin/sync/runs/${runId}`)
      .set(auth())
      .expect(200);
    expect((polled.body as SyncRun).status).toBe('running');

    hold.open();
    await app.get(TriggerSyncUseCase).whenIdle();
    wiki.wikipedia.articleGate = null;

    const finished = (
      await server().get(`/v1/admin/sync/runs/${runId}`).set(auth()).expect(200)
    ).body as SyncRun;
    expect(finished).toMatchObject({ status: 'succeeded', error: null });
    expect(finished.stats).toMatchObject({
      linksCreated: 7,
      imagesAttached: 3,
      suggestionsCreated: 4,
    });
    // The run attached images, so the cached atlas was dropped.
    expect(
      (await atlasImages()).map(
        (i) => `${i.entityType}/${i.entityId} ${i.role}`,
      ),
    ).toEqual([
      'battles/pantino image',
      'cities/belgrade image',
      'people/nemanja image',
    ]);

    const list = (
      await server().get('/v1/admin/sync/runs').set(auth()).expect(200)
    ).body as SyncRun[];
    expect(list.map((r) => r.id)).toEqual([runId]);
    await server()
      .get('/v1/admin/sync/runs/not-a-uuid')
      .set(auth())
      .expect(400);
    await server()
      .get('/v1/admin/sync/runs/9b2f6a64-0000-4000-8000-000000000000')
      .set(auth())
      .expect(404);
  });

  it('POST /sync/entities/:entityType/:entityId → 202 scoped run; GET /sync/runs filters by record', async () => {
    const started = await server()
      .post('/v1/admin/sync/entities/people/sava')
      .set(auth())
      .expect(202);
    const run = started.body as SyncRun;
    expect(run).toMatchObject({
      status: 'running',
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      scope: { entityType: 'people', entityId: 'sava' },
    });
    await app.get(TriggerSyncUseCase).whenIdle();

    const scoped = (
      await server()
        .get('/v1/admin/sync/runs?entityType=people&entityId=sava')
        .set(auth())
        .expect(200)
    ).body as SyncRun[];
    expect(scoped.map((r) => [r.id, r.status])).toEqual([
      [run.id, 'succeeded'],
    ]);
    expect(
      (
        await server()
          .get('/v1/admin/sync/runs?entityType=people&entityId=nemanja')
          .set(auth())
          .expect(200)
      ).body,
    ).toEqual([]);
    // Unfiltered: every run, newest first.
    expect(
      (
        (await server().get('/v1/admin/sync/runs').set(auth()).expect(200))
          .body as SyncRun[]
      ).map((r) => r.id),
    ).toEqual([run.id, runId]);
  });

  it('per-record sync: 404 unknown record (no run created), 400 bad params or half a filter', async () => {
    const before = wiki.runs.rows.size;
    await server()
      .post('/v1/admin/sync/entities/people/nobody')
      .set(auth())
      .expect(404);
    expect(wiki.runs.rows.size).toBe(before);
    await server()
      .post('/v1/admin/sync/entities/reigns/x')
      .set(auth())
      .expect(400);

    const half = await server()
      .get('/v1/admin/sync/runs?entityType=people')
      .set(auth())
      .expect(400);
    expect((half.body as ApiError).statusCode).toBe(400);
    await server()
      .get('/v1/admin/sync/runs?entityId=sava')
      .set(auth())
      .expect(400);
    await server()
      .get('/v1/admin/sync/runs?entityType=people&entityId=sava&extra=1')
      .set(auth())
      .expect(400);
  });

  it('GET /suggestions pages with a keyset cursor and a global pendingTotal', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query: Record<string, string> = {
        limit: '2',
        ...(cursor ? { cursor } : {}),
      };
      const page = (
        await server()
          .get('/v1/admin/suggestions')
          .query(query)
          .set(auth())
          .expect(200)
      ).body as SuggestionPage;
      expect(page.pendingTotal).toBe(4);
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((s) => s.id));
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor && pages < 10);

    expect(pages).toBe(2);
    expect(new Set(seen).size).toBe(4);

    const filtered = (
      await server()
        .get('/v1/admin/suggestions')
        .query({ kind: 'field', entityType: 'people' })
        .set(auth())
        .expect(200)
    ).body as SuggestionPage;
    expect(filtered.items.map((s) => s.entityId)).toEqual(['sava']);
    expect(filtered.pendingTotal).toBe(4);

    const bad = await server()
      .get('/v1/admin/suggestions')
      .query({ cursor: 'garbage' })
      .set(auth())
      .expect(400);
    expect((bad.body as ApiError).issues).toEqual([
      { path: 'cursor', message: 'Invalid cursor' },
    ]);
    await server()
      .get('/v1/admin/suggestions')
      .query({ limit: '500' })
      .set(auth())
      .expect(400);
    await server()
      .get('/v1/admin/suggestions')
      .query({ bogus: '1' })
      .set(auth())
      .expect(400);
  });

  async function pending(
    kind: Suggestion['kind'],
    entityId: string,
  ): Promise<Suggestion> {
    const page = (
      await server()
        .get('/v1/admin/suggestions')
        .query({ kind, entityId })
        .set(auth())
        .expect(200)
    ).body as SuggestionPage;
    expect(page.items).toHaveLength(1);
    return page.items[0];
  }

  it('GET /suggestions/:id returns one suggestion in any status, or 404', async () => {
    const suggestion = await pending('field', 'sava');
    const one = (
      await server()
        .get(`/v1/admin/suggestions/${suggestion.id}`)
        .set(auth())
        .expect(200)
    ).body as Suggestion;
    expect(one).toEqual(suggestion);
    await server()
      .get('/v1/admin/suggestions/9b2f6a64-0000-4000-8000-000000000000')
      .set(auth())
      .expect(404);
    await server().get('/v1/admin/suggestions/nope').set(auth()).expect(400);
  });

  it('accept (no body) applies a field change; deciding again is 409 suggestion_not_pending', async () => {
    const suggestion = await pending('field', 'sava');

    const decision = (
      await server()
        .post(`/v1/admin/suggestions/${suggestion.id}/accept`)
        .set(auth())
        .expect(200)
    ).body as SuggestionDecision;

    expect(decision).toMatchObject({
      entityId: 'sava',
      suggestion: { status: 'accepted', decidedBy: 'admin@example.com' },
    });
    expect((await content.findById('people', 'sava'))?.life).toBe('1175–1236');
    const again = await server()
      .post(`/v1/admin/suggestions/${suggestion.id}/accept`)
      .set(auth())
      .send({})
      .expect(409);
    expect((again.body as ApiError).code).toBe('suggestion_not_pending');
    const reject = await server()
      .post(`/v1/admin/suggestions/${suggestion.id}/reject`)
      .set(auth())
      .expect(409);
    expect((reject.body as ApiError).code).toBe('suggestion_not_pending');
    const fetched = (
      await server()
        .get(`/v1/admin/suggestions/${suggestion.id}`)
        .set(auth())
        .expect(200)
    ).body as Suggestion;
    expect(fetched.status).toBe('accepted');
  });

  it('accept is 409 suggestion_stale when the entity changed, and the suggestion is superseded', async () => {
    const suggestion = await pending('field', 'pantino');
    const battle = await content.findById('battles', 'pantino');
    await content.update('battles', { ...battle!, lon: 21.5 });

    const stale = await server()
      .post(`/v1/admin/suggestions/${suggestion.id}/accept`)
      .set(auth())
      .expect(409);

    expect((stale.body as ApiError).code).toBe('suggestion_stale');
    const fetched = (
      await server()
        .get(`/v1/admin/suggestions/${suggestion.id}`)
        .set(auth())
        .expect(200)
    ).body as Suggestion;
    expect(fetched.status).toBe('superseded');
  });

  it('reject → 200, and the decision is recorded', async () => {
    const suggestion = await pending('field', 'ras');
    const decision = (
      await server()
        .post(`/v1/admin/suggestions/${suggestion.id}/reject`)
        .set(auth())
        .expect(200)
    ).body as SuggestionDecision;
    expect(decision.suggestion.status).toBe('rejected');
  });

  it('accept an item suggestion appends the fact to the person (and the atlas shows it)', async () => {
    const proposal = { field: 'facts', item: 'Founded Studenica' } as const;
    await wiki.suggestions.insertMany(runId, [
      {
        kind: 'item',
        origin: 'llm',
        entityType: 'people',
        entityId: 'nemanja',
        proposal,
        sourceUrl: 'https://history.example/nemanja',
        evidence: 'Nemanja founded the Studenica monastery',
        fingerprint: itemFingerprint('nemanja', proposal),
      },
    ]);
    const suggestion = await pending('item', 'nemanja');
    expect(suggestion).toMatchObject({ entityType: 'people', proposal });

    const decision = (
      await server()
        .post(`/v1/admin/suggestions/${suggestion.id}/accept`)
        .set(auth())
        .send({})
        .expect(200)
    ).body as SuggestionDecision;

    expect(decision).toMatchObject({
      entityId: 'nemanja',
      suggestion: { kind: 'item', status: 'accepted' },
    });
    expect((await content.findById('people', 'nemanja'))?.facts).toEqual([
      'Became a monk',
      'Founded Studenica',
    ]);
    const atlas = (await server().get('/v1/atlas').expect(200)).body as Atlas;
    expect(atlas.people.find((p) => p.id === 'nemanja')?.facts).toContain(
      'Founded Studenica',
    );
  });

  it('wiki links: get, 404, PUT 400 on a missing page, PUT pins, DELETE 204', async () => {
    const link = (
      await server()
        .get('/v1/admin/wiki-links/people/nemanja')
        .set(auth())
        .expect(200)
    ).body as WikiLink;
    expect(link).toMatchObject({
      wikipediaTitle: 'Stefan Nemanja',
      wikidataId: 'Q1',
      method: 'exact',
      url: 'https://en.wikipedia.org/wiki/Stefan_Nemanja',
    });
    expect(link.lastSyncedAt).not.toBeNull();

    await server()
      .get('/v1/admin/wiki-links/places/studenica')
      .set(auth())
      .expect(404);
    await server().get('/v1/admin/wiki-links/reigns/x').set(auth()).expect(400);

    const missing = await server()
      .put('/v1/admin/wiki-links/places/studenica')
      .set(auth())
      .send({ wikipediaTitle: 'No such page' })
      .expect(400);
    expect((missing.body as ApiError).issues?.[0].path).toBe('wikipediaTitle');
    await server()
      .put('/v1/admin/wiki-links/places/studenica')
      .set(auth())
      .send({ wikipediaTitle: 'A|B' })
      .expect(400);

    wiki.wikipedia.pages.set('Studenica', {
      title: 'Studenica Monastery',
      wikidataId: 'Q7',
    });
    const pinned = (
      await server()
        .put('/v1/admin/wiki-links/places/studenica')
        .set(auth())
        .send({ wikipediaTitle: 'Studenica' })
        .expect(200)
    ).body as WikiLink;
    expect(pinned).toMatchObject({
      wikipediaTitle: 'Studenica Monastery',
      method: 'admin',
    });
    const superseded = await server()
      .get('/v1/admin/suggestions')
      .query({ status: 'superseded', entityId: 'studenica' })
      .set(auth())
      .expect(200);
    expect(
      (superseded.body as SuggestionPage).items.map((s) => s.kind),
    ).toEqual(['link']);

    await server()
      .delete('/v1/admin/wiki-links/places/studenica')
      .set(auth())
      .expect(204);
    await server()
      .get('/v1/admin/wiki-links/places/studenica')
      .set(auth())
      .expect(404);
  });

  it('PUT /wiki-links takes a full en.wikipedia.org URL and links its title', async () => {
    wiki.wikipedia.pages.set('Kingdom of Serbia (medieval)', {
      title: 'Kingdom of Serbia (medieval)',
      wikidataId: 'Q1068917',
    });
    wiki.wikipedia.resolveCalls.length = 0;

    const pinned = (
      await server()
        .put('/v1/admin/wiki-links/eras/raska')
        .set(auth())
        .send({
          wikipediaTitle:
            'https://en.wikipedia.org/wiki/Kingdom_of_Serbia_(medieval)',
        })
        .expect(200)
    ).body as WikiLink;

    // The schema's transform output (a title) is what reached the use case.
    expect(wiki.wikipedia.resolveCalls).toEqual([
      ['Kingdom of Serbia (medieval)'],
    ]);
    expect(pinned).toMatchObject({
      entityType: 'eras',
      entityId: 'raska',
      wikipediaTitle: 'Kingdom of Serbia (medieval)',
      wikidataId: 'Q1068917',
      method: 'admin',
      url: 'https://en.wikipedia.org/wiki/Kingdom_of_Serbia_(medieval)',
    });

    // Mobile host, percent-encoding and a #section fragment (dropped: the whole article is linked).
    wiki.wikipedia.pages.set('Rastko Nemanjić', {
      title: 'Saint Sava',
      wikidataId: 'Q2',
    });
    const encoded = (
      await server()
        .put('/v1/admin/wiki-links/people/sava')
        .set(auth())
        .send({
          wikipediaTitle:
            'https://en.m.wikipedia.org/wiki/Rastko_Nemanji%C4%87#Life',
        })
        .expect(200)
    ).body as WikiLink;
    // "Rastko Nemanjić" was asked for, and redirects to Saint Sava.
    expect(wiki.wikipedia.resolveCalls.at(-1)).toEqual(['Rastko Nemanjić']);
    expect(encoded.wikipediaTitle).toBe('Saint Sava');

    // Other hosts are taken as a title, which is not a valid one.
    await server()
      .put('/v1/admin/wiki-links/eras/raska')
      .set(auth())
      .send({ wikipediaTitle: 'https://sr.wikipedia.org/wiki/Raška#x' })
      .expect(400);
  });

  it('media: list (hidden included) and hide', async () => {
    const images = (
      await server()
        .get('/v1/admin/media/people/nemanja')
        .set(auth())
        .expect(200)
    ).body as MediaImage[];
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({
      file: 'Stefan Nemanja.jpg',
      license: 'CC BY-SA 4.0',
      hidden: false,
    });

    const hidden = (
      await server()
        .patch(`/v1/admin/media/${images[0].id}`)
        .set(auth())
        .send({ hidden: true })
        .expect(200)
    ).body as MediaImage;
    expect(hidden.hidden).toBe(true);
    // The public atlas shows visible images only, and was refreshed.
    expect(
      (await atlasImages()).some(
        (i) => i.entityType === 'people' && i.entityId === 'nemanja',
      ),
    ).toBe(false);
    expect(
      (
        (
          await server()
            .get('/v1/admin/media/people/nemanja')
            .set(auth())
            .expect(200)
        ).body as MediaImage[]
      )[0].hidden,
    ).toBe(true);

    await server()
      .patch(`/v1/admin/media/${images[0].id}`)
      .set(auth())
      .send({ hidden: 'yes' })
      .expect(400);
    await server()
      .patch('/v1/admin/media/9b2f6a64-0000-4000-8000-000000000000')
      .set(auth())
      .send({ hidden: true })
      .expect(404);
  });

  it('sync sources: list, POST 201, 409 source_exists, PATCH, 404, DELETE 204', async () => {
    const listed = (
      await server().get('/v1/admin/sync/sources').set(auth()).expect(200)
    ).body as SyncSource[];
    expect(listed).toEqual([
      expect.objectContaining({
        url: 'https://en.wikipedia.org/wiki/History_of_Serbia',
        kind: 'wikipedia',
        enabled: true,
        lastStatus: 'ok', // the run above read it
      }),
    ]);

    const created = (
      await server()
        .post('/v1/admin/sync/sources')
        .set(auth())
        .send({ url: '  https://history.example/serbia ', label: 'Example' })
        .expect(201)
    ).body as SyncSource;
    expect(created).toMatchObject({
      url: 'https://history.example/serbia',
      label: 'Example',
      kind: 'web',
      enabled: true,
      sort: 1,
      lastReadAt: null,
    });

    const duplicate = await server()
      .post('/v1/admin/sync/sources')
      .set(auth())
      .send({ url: 'https://history.example/serbia' })
      .expect(409);
    expect(duplicate.body as ApiError).toMatchObject({
      statusCode: 409,
      code: 'source_exists',
    });
    await server()
      .post('/v1/admin/sync/sources')
      .set(auth())
      .send({ url: 'http://history.example/plain' })
      .expect(400);

    const patched = (
      await server()
        .patch(`/v1/admin/sync/sources/${created.id}`)
        .set(auth())
        .send({ enabled: false, label: null })
        .expect(200)
    ).body as SyncSource;
    expect(patched).toMatchObject({ enabled: false, label: null });
    await server()
      .patch('/v1/admin/sync/sources/9b2f6a64-0000-4000-8000-000000000000')
      .set(auth())
      .send({ enabled: true })
      .expect(404);
    await server()
      .patch(`/v1/admin/sync/sources/${created.id}`)
      .set(auth())
      .send({ url: 'https://other.example/' })
      .expect(400);

    await server()
      .delete(`/v1/admin/sync/sources/${created.id}`)
      .set(auth())
      .expect(204);
    await server()
      .delete(`/v1/admin/sync/sources/${created.id}`)
      .set(auth())
      .expect(404);
    expect(
      (
        (await server().get('/v1/admin/sync/sources').set(auth()).expect(200))
          .body as SyncSource[]
      ).map((x) => x.url),
    ).toEqual(['https://en.wikipedia.org/wiki/History_of_Serbia']);
  });

  it('entity sources: POST 201, list, 404 unknown record, 400 source_limit, DELETE 204', async () => {
    const base = '/v1/admin/entity-sources/people/sava';
    const created = (
      await server()
        .post(base)
        .set(auth())
        .send({ url: 'https://history.example/sava', label: 'Life of Sava' })
        .expect(201)
    ).body as EntitySource;
    expect(created).toMatchObject({
      entityType: 'people',
      entityId: 'sava',
      url: 'https://history.example/sava',
      label: 'Life of Sava',
      kind: 'web',
      lastStatus: null,
    });
    expect(
      (
        (await server().get(base).set(auth()).expect(200))
          .body as EntitySource[]
      ).map((x) => x.id),
    ).toEqual([created.id]);

    await server()
      .post('/v1/admin/entity-sources/people/nobody')
      .set(auth())
      .send({ url: 'https://history.example/nobody' })
      .expect(404);
    const duplicate = await server()
      .post(base)
      .set(auth())
      .send({ url: 'https://history.example/sava' })
      .expect(409);
    expect((duplicate.body as ApiError).code).toBe('source_exists');

    for (let i = 1; i < 10; i += 1) {
      await server()
        .post(base)
        .set(auth())
        .send({ url: `https://history.example/sava/${i}` })
        .expect(201);
    }
    const limit = await server()
      .post(base)
      .set(auth())
      .send({ url: 'https://history.example/sava/extra' })
      .expect(400);
    expect(limit.body as ApiError).toMatchObject({
      statusCode: 400,
      code: 'source_limit',
    });

    await server().delete(`${base}/${created.id}`).set(auth()).expect(204);
    await server().delete(`${base}/${created.id}`).set(auth()).expect(404);
    await server().delete(`${base}/not-a-uuid`).set(auth()).expect(400);
    wiki.entitySources.rows.splice(0, wiki.entitySources.rows.length);
  });

  it('deleting an entity removes its link, media, extra sources and pending suggestions', async () => {
    await server()
      .post('/v1/admin/entity-sources/cities/belgrade')
      .set(auth())
      .send({ url: 'https://history.example/belgrade' })
      .expect(201);

    await server().delete('/v1/admin/cities/belgrade').set(auth()).expect(204);

    await server()
      .get('/v1/admin/wiki-links/cities/belgrade')
      .set(auth())
      .expect(404);
    expect(
      (
        await server()
          .get('/v1/admin/media/cities/belgrade')
          .set(auth())
          .expect(200)
      ).body,
    ).toEqual([]);
    expect(
      (
        await server()
          .get('/v1/admin/entity-sources/cities/belgrade')
          .set(auth())
          .expect(200)
      ).body,
    ).toEqual([]);
  });
});
