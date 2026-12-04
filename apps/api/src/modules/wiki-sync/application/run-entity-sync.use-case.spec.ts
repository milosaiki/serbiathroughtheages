import type { SyncRunScope } from '@srb/contracts';
import { syncHarness } from '../../../../test/support/wiki-sync-harness.js';
import type { ArticleSource } from './ports/wikimedia.ports.js';
import { wikipediaUrl } from '../domain/sync-entity.js';
import { fieldFingerprint } from '../domain/fingerprint.js';
import { RECORD_GONE } from './run-entity-sync.use-case.js';

const NEMANJA: SyncRunScope = { entityType: 'people', entityId: 'nemanja' };
const WEB_URL = 'https://history.example/nemanja';
const WEB_TEXT =
  'Stefan Nemanja was the Grand Župan of Serbia who united the Serbian lands. His sons Vukan and Saint Sava survived him. He founded the Studenica monastery. He became a monk in 1196.';
const ARTICLE_URL = wikipediaUrl('Stefan Nemanja');

const NEMANJA_ARTICLE: ArticleSource = {
  title: 'Stefan Nemanja',
  extract: [
    'Stefan Nemanja was the Grand Prince of the Serbian Grand Principality from 1166 to 1196.',
    '',
    '== Reign ==',
    'He took power in 1166 and abdicated in 1196.',
    '',
    '== References ==',
    'Fine 1994.',
  ].join('\n'),
  links: [],
  sections: [
    { index: 1, level: 2, heading: 'Reign' },
    { index: 2, level: 2, heading: 'References' },
  ],
};

type Harness = ReturnType<typeof syncHarness>;

async function link(
  h: Harness,
  scope: SyncRunScope,
  wikipediaTitle: string,
  wikidataId: string | null,
): Promise<void> {
  await h.links.save({
    ...scope,
    wikipediaTitle,
    wikidataId,
    method: 'exact',
    lastSyncedAt: null,
  });
}

function plainPage(h: Harness, url: string, body: string): void {
  h.webPages.pages.set(url, {
    url,
    contentType: 'text/plain; charset=utf-8',
    body,
  });
}

/** Nemanja linked, with his article and one web source. */
async function linkedNemanja(h: Harness): Promise<void> {
  await link(h, NEMANJA, 'Stefan Nemanja', 'Q1');
  h.wikipedia.articles.set('Stefan Nemanja', NEMANJA_ARTICLE);
  plainPage(h, WEB_URL, WEB_TEXT);
  await h.entitySources.create(NEMANJA, { url: WEB_URL, label: null });
}

/** `count` words, ~6 characters each. */
function words(count: number, seed: string): string {
  return Array.from({ length: count }, (_, i) => `${seed}${i % 100}`).join(' ');
}

describe('RunEntitySyncUseCase', () => {
  it('links an unlinked record by its own name, then syncs Wikidata and images for it only', async () => {
    const h = syncHarness();
    const run = await h.runEntity(NEMANJA);

    expect(run).toMatchObject({
      status: 'succeeded',
      error: null,
      llmEnabled: false,
      scope: NEMANJA,
    });
    expect(run.stats).toMatchObject({
      linksCreated: 1,
      entitiesMatched: 1,
      imagesAttached: 1,
      llmCalls: 0,
      warnings: [],
    });
    expect([...h.links.rows.values()]).toEqual([
      expect.objectContaining({
        entityType: 'people',
        entityId: 'nemanja',
        wikipediaTitle: 'Stefan Nemanja',
        method: 'exact',
        wikidataId: 'Q1',
        lastSyncedAt: expect.any(Date) as Date,
      }),
    ]);
    expect(
      h.media.rows.map(
        (m) => `${m.entityType}/${m.entityId} ${m.role} ${m.file}`,
      ),
    ).toEqual(['people/nemanja image Stefan Nemanja.jpg']);
    expect(h.publicAtlas.refreshes).toBe(1);
    // Only the record's own name was looked up; no global source was read.
    expect(h.wikipedia.resolveCalls.flat()).not.toContain('Saint Sava');
    expect(h.wikipedia.articleCalls).toEqual([]);
    expect(h.suggestions.all()).toEqual([]);

    // Another record's run: its Wikidata difference becomes a suggestion; nemanja is untouched.
    const sava = await h.runEntity({ entityType: 'people', entityId: 'sava' });
    expect(sava.status).toBe('succeeded');
    expect(
      h.suggestions
        .all()
        .map((s) => [s.kind, s.entityId, s.origin, s.proposal]),
    ).toEqual([
      [
        'field',
        'sava',
        'wikidata',
        { field: 'life', current: '1174–1236', proposed: '1175–1236' },
      ],
    ]);
    expect(h.media.rows.length).toBe(1);
  });

  it('links nothing (and syncs nothing from Wikimedia) when its name finds no page', async () => {
    const h = syncHarness();
    // No page under the bare name "Studenica", and a per-record run has no article links to try.
    const run = await h.runEntity({
      entityType: 'places',
      entityId: 'studenica',
    });
    expect(run.status).toBe('succeeded');
    expect(h.links.rows.size).toBe(0);
    expect(h.media.rows.length).toBe(0);
    expect(run.stats.linksCreated).toBe(0);
  });

  it('turns a linked person’s article and web source into field and item suggestions', async () => {
    const h = syncHarness({ llm: true });
    await linkedNemanja(h);
    h.extractor.respondProfile({
      fields: [
        {
          field: 'bio',
          value: 'Grand Župan of Serbia who united the Serbian lands.',
          sourceUrl: WEB_URL,
          quote: 'Grand Župan of Serbia who united the Serbian lands',
        },
        // Equal to the current value: dropped.
        {
          field: 'reignLabel',
          value: '1166–1196',
          sourceUrl: ARTICLE_URL,
          quote: 'from 1166 to 1196',
        },
      ],
      items: [
        {
          field: 'facts',
          fact: 'Founded the Studenica monastery',
          sourceUrl: WEB_URL,
          quote: 'He founded the Studenica monastery',
        },
        // Already a fact: dropped.
        {
          field: 'facts',
          fact: 'Became a monk',
          sourceUrl: WEB_URL,
          quote: 'He became a monk in 1196',
        },
        {
          field: 'relations',
          relation: { label: 'Sons', values: ['Vukan', 'Saint Sava'] },
          sourceUrl: WEB_URL,
          quote: 'His sons Vukan and Saint Sava survived him',
        },
      ],
      events: [],
    });

    const run = await h.runEntity(NEMANJA);

    expect(run.status).toBe('succeeded');
    expect(run.stats).toMatchObject({ llmCalls: 1, warnings: [] });
    expect(h.extractor.profileCalls).toHaveLength(1);
    const [call] = h.extractor.profileCalls;
    expect(call).toMatchObject({
      entityType: 'people',
      name: 'Stefan Nemanja',
    });
    expect(call.current).toMatchObject({
      bio: 'Founder of the dynasty.',
      reignLabel: '1166–1196',
      facts: ['Became a monk'],
      relations: [{ label: 'Sons', values: ['sava'] }],
    });
    // Wikipedia link first (lead without a heading, References skipped), then the web source.
    expect(call.sources).toEqual([
      {
        url: ARTICLE_URL,
        text: 'Stefan Nemanja was the Grand Prince of the Serbian Grand Principality from 1166 to 1196.\n\n## Reign\nHe took power in 1166 and abdicated in 1196.',
      },
      { url: WEB_URL, text: WEB_TEXT },
    ]);

    const llm = h.suggestions.all().filter((s) => s.origin === 'llm');
    expect(
      llm.map((s) => [s.kind, s.proposal, s.sourceUrl, s.evidence]),
    ).toEqual([
      [
        'field',
        {
          field: 'bio',
          current: 'Founder of the dynasty.',
          proposed: 'Grand Župan of Serbia who united the Serbian lands.',
        },
        WEB_URL,
        'Grand Župan of Serbia who united the Serbian lands',
      ],
      [
        'item',
        { field: 'facts', item: 'Founded the Studenica monastery' },
        WEB_URL,
        'He founded the Studenica monastery',
      ],
      [
        'item',
        {
          field: 'relations',
          item: { label: 'Sons', values: ['Vukan', 'sava'] },
        },
        WEB_URL,
        'His sons Vukan and Saint Sava survived him',
      ],
    ]);
    expect(llm[0]).toMatchObject({
      entityType: 'people',
      entityId: 'nemanja',
      fingerprint: fieldFingerprint(
        'people',
        'nemanja',
        'bio',
        'Founder of the dynasty.',
        'Grand Župan of Serbia who united the Serbian lands.',
      ),
    });
    expect(run.stats.suggestionsCreated).toBe(h.suggestions.all().length);
    expect(h.entitySources.rows[0]).toMatchObject({
      lastStatus: 'ok',
      lastError: null,
    });
  });

  it('without an LLM reads no text source and still succeeds (llmEnabled: false)', async () => {
    const h = syncHarness();
    await linkedNemanja(h);

    const run = await h.runEntity(NEMANJA);

    expect(run).toMatchObject({ status: 'succeeded', llmEnabled: false });
    expect(h.extractor.profileCalls).toEqual([]);
    expect(h.webPages.requested).toEqual([]);
    expect(h.wikipedia.articleCalls).toEqual([]);
    expect(h.suggestions.all().filter((s) => s.origin === 'llm')).toEqual([]);
    // Wikidata and images still ran.
    expect(run.stats.imagesAttached).toBe(1);
    expect(h.links.rows.get('people:nemanja')?.lastSyncedAt).not.toBeNull();
  });

  it('a failing extra source is recorded on its row and makes the run partial', async () => {
    const h = syncHarness({ llm: true });
    await linkedNemanja(h);
    const broken = 'https://history.example/gone';
    await h.entitySources.create(NEMANJA, { url: broken, label: null });

    const run = await h.runEntity(NEMANJA);

    expect(run.status).toBe('partial');
    expect(run.stats.warnings).toEqual([
      `source ${broken} failed: history.example: HTTP 404`,
    ]);
    expect(
      h.entitySources.rows.map((r) => [r.url, r.lastStatus, r.lastError]),
    ).toEqual([
      [WEB_URL, 'ok', null],
      [broken, 'error', 'history.example: HTTP 404'],
    ]);
    // The other sources still reached the model.
    expect(h.extractor.profileCalls[0]?.sources.map((s) => s.url)).toEqual([
      ARTICLE_URL,
      WEB_URL,
    ]);
  });

  it('a failing linked article is a warning; the extra sources still run', async () => {
    const h = syncHarness({ llm: true });
    await linkedNemanja(h);
    h.wikipedia.failArticle = true;

    const run = await h.runEntity(NEMANJA);

    expect(run.status).toBe('partial');
    expect(run.stats.warnings).toEqual([
      `source ${ARTICLE_URL} failed: en.wikipedia.org/w/api.php: HTTP 503 after 4 attempts`,
    ]);
    expect(h.extractor.profileCalls[0]?.sources.map((s) => s.url)).toEqual([
      WEB_URL,
    ]);
  });

  it('a city has no text fields: no source is read and the model is not called', async () => {
    const h = syncHarness({ llm: true });
    const belgrade: SyncRunScope = {
      entityType: 'cities',
      entityId: 'belgrade',
    };
    plainPage(h, WEB_URL, WEB_TEXT);
    await h.entitySources.create(belgrade, { url: WEB_URL, label: null });

    const run = await h.runEntity(belgrade);

    expect(run.status).toBe('succeeded');
    expect(h.extractor.profileCalls).toEqual([]);
    expect(h.webPages.requested).toEqual([]);
    expect(h.links.rows.get('cities:belgrade')?.wikipediaTitle).toBe(
      'Belgrade',
    );
  });

  it('an era gets event suggestions for itself; known and out-of-range years are skipped', async () => {
    const h = syncHarness({ llm: true });
    const raska: SyncRunScope = { entityType: 'eras', entityId: 'raska' };
    const url = wikipediaUrl('Grand Principality of Serbia');
    h.wikipedia.articles.set('Grand Principality of Serbia', {
      title: 'Grand Principality of Serbia',
      extract:
        'Nemanja took power in 1166. In 1190 the Byzantine army defeated Nemanja at the Morava. The Serbs lost at Kosovo in 1389.',
      links: [],
      sections: [],
    });
    h.extractor.respondProfile({
      fields: [],
      items: [],
      events: [
        {
          year: '1190',
          text: 'Byzantine victory at the Morava',
          sourceUrl: url,
          quote: 'In 1190 the Byzantine army defeated Nemanja',
        },
        {
          year: '1166',
          text: 'Nemanja takes power',
          sourceUrl: url,
          quote: 'Nemanja took power in 1166',
        },
        {
          year: '1389',
          text: 'Battle of Kosovo',
          sourceUrl: url,
          quote: 'The Serbs lost at Kosovo in 1389',
        },
      ],
    });

    const run = await h.runEntity(raska);

    expect(run.status).toBe('succeeded');
    // Matched by its own name ("Grand Principality of Raška" redirects to the Serbia article).
    expect(h.links.rows.get('eras:raska')?.wikipediaTitle).toBe(
      'Grand Principality of Serbia',
    );
    expect(
      h.suggestions
        .all()
        .filter((s) => s.kind === 'event')
        .map((s) => [s.entityId, s.proposal, s.evidence]),
    ).toEqual([
      [
        'raska',
        {
          eraId: 'raska',
          event: { year: '1190', text: 'Byzantine victory at the Morava' },
        },
        'In 1190 the Byzantine army defeated Nemanja',
      ],
    ]);
    expect(h.log.lines).toContain(
      'info profile proposal skipped for eras:raska: event "1389" outside era raska (1166–1217)',
    );
  });

  it('splits the 40 000-character budget over the sources; unused share flows to later ones', async () => {
    const h = syncHarness({ llm: true });
    await link(h, NEMANJA, 'Stefan Nemanja', 'Q1');
    h.wikipedia.articles.set('Stefan Nemanja', {
      ...NEMANJA_ARTICLE,
      extract: 'A short lead about Nemanja.',
      sections: [],
    });
    const long = (title: string, seed: string): ArticleSource => ({
      title,
      extract: [1, 2, 3, 4]
        .map((n) => `== Part ${n} ==\n${words(1_500, seed)}`)
        .join('\n\n'),
      links: [],
      sections: [],
    });
    h.wikipedia.articles.set('Long One', long('Long One', 'a'));
    h.wikipedia.articles.set('Long Two', long('Long Two', 'b'));
    const one = 'https://en.wikipedia.org/wiki/Long_One';
    const two = 'https://en.wikipedia.org/wiki/Long_Two';
    await h.entitySources.create(NEMANJA, { url: one, label: null });
    await h.entitySources.create(NEMANJA, { url: two, label: null });

    await h.runEntity(NEMANJA);

    const sources = h.extractor.profileCalls[0]?.sources ?? [];
    expect(sources.map((s) => s.url)).toEqual([ARTICLE_URL, one, two]);
    const [lead, first, second] = sources.map((s) => s.text.length);
    expect(sources[0]?.text).toBe('A short lead about Nemanja.');
    // The lead used far less than its third, so the others share the rest evenly.
    expect(first).toBeGreaterThan(40_000 / 3);
    expect(first).toBeLessThanOrEqual(Math.floor((40_000 - lead) / 2));
    expect(lead + first + second).toBeLessThanOrEqual(40_000);
    expect(second).toBeGreaterThan(first - 10);
    // Cut at a word boundary.
    expect(sources[1]?.text).toMatch(/a\d+$/);
    expect(sources[2]?.text).toMatch(/b\d+$/);
  });

  it('fails the run when the record no longer exists', async () => {
    const h = syncHarness();
    const run = await h.runEntity({ entityType: 'people', entityId: 'nobody' });
    expect(run).toMatchObject({ status: 'failed', error: RECORD_GONE });
  });
});
