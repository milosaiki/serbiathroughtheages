import { commonsImage } from '../../../../test/support/wiki-sync-fakes.js';
import {
  battleCreateSchema,
  personCreateSchema,
  placeCreateSchema,
} from '@srb/contracts';
import {
  DEFAULT_SOURCES,
  syncHarness,
} from '../../../../test/support/wiki-sync-harness.js';
import { HISTORY_OF_SERBIA_URL } from '../../../../test/support/wiki-sync-fakes.js';
import { MIDDLE_AGES_TEXT } from '../../../../test/support/wiki-sync-fixtures.js';
import type { WikidataFacts } from '../domain/wiki-page.js';
import { NO_ENABLED_SOURCES } from './run-sync.use-case.js';

/** Changes some statements of a fixture item. */
function patchItem(
  h: ReturnType<typeof syncHarness>,
  id: string,
  partial: Partial<WikidataFacts>,
): void {
  const item = h.wikidata.items.get(id);
  if (!item) {
    throw new Error(`fixture item ${id} missing`);
  }
  h.wikidata.items.set(id, { ...item, ...partial });
}

function summary(suggestion: {
  kind: string;
  entityType: string;
  entityId: string | null;
  proposal: unknown;
}) {
  return {
    kind: suggestion.kind,
    ref: `${suggestion.entityType}/${suggestion.entityId}`,
    proposal: suggestion.proposal,
  };
}

describe('RunSyncUseCase', () => {
  it('auto-links exact matches, attaches free images and queues the rest', async () => {
    const h = syncHarness();
    const run = await h.run();

    expect(run.status).toBe('succeeded');
    expect(run.llmEnabled).toBe(false);
    expect(run.error).toBeNull();
    expect(run.stats).toMatchObject({
      sectionsRead: 2, // lead + Middle Ages; References skipped
      linksCreated: 7,
      entitiesMatched: 8,
      imagesAttached: 3,
      suggestionsCreated: 4,
      llmCalls: 0,
      warnings: [],
    });

    const links = Object.fromEntries(
      [...h.links.rows.values()].map((l) => [
        `${l.entityType}/${l.entityId}`,
        [l.wikipediaTitle, l.method, l.wikidataId],
      ]),
    );
    expect(links).toEqual({
      'people/nemanja': ['Stefan Nemanja', 'exact', 'Q1'],
      'people/sava': ['Saint Sava', 'exact', 'Q2'],
      'battles/pantino': ['Battle of Pantino', 'exact', 'Q3'],
      'cities/belgrade': ['Belgrade', 'exact', 'Q4'],
      'cities/ras': ['Ras (fortress)', 'exact', 'Q5'],
      'dynasties/nemanjic': ['House of Nemanjić', 'exact', 'Q6'],
      // The name redirects to a whole article whose P31 fits: exact.
      'eras/raska': ['Grand Principality of Serbia', 'exact', 'Q8'],
    });
    expect(
      [...h.links.rows.values()].every((l) => l.lastSyncedAt !== null),
    ).toBe(true);

    expect(h.suggestions.all().map(summary)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'link',
          ref: 'places/studenica',
          proposal: expect.objectContaining({
            wikipediaTitle: 'Studenica Monastery',
          }),
        }),
        {
          kind: 'field',
          ref: 'people/sava',
          proposal: {
            field: 'life',
            current: '1174–1236',
            proposed: '1175–1236',
          },
        },
        {
          kind: 'field',
          ref: 'battles/pantino',
          proposal: {
            field: 'coordinates',
            current: { lon: 20.9, lat: 42.9 },
            proposed: { lon: 20.96, lat: 42.9 },
          },
        },
        {
          kind: 'field',
          ref: 'cities/ras',
          proposal: {
            field: 'coordinates',
            current: { lon: 20.43, lat: 43.12 },
            proposed: { lon: 20.48, lat: 43.2 },
          },
        },
      ]),
    );
    expect(h.suggestions.all()).toHaveLength(4);

    const files = h.media.rows
      .map((m) => `${m.entityType}/${m.entityId}: ${m.file}`)
      .sort();
    expect(files).toEqual([
      'battles/pantino: Pantino map.png',
      'cities/belgrade: Belgrade view.jpg',
      'people/nemanja: Stefan Nemanja.jpg',
    ]);
    const nemanja = h.media.rows.find((m) => m.entityId === 'nemanja');
    expect(nemanja).toMatchObject({
      license: 'CC BY-SA 4.0',
      artist: 'Example',
      credit: 'Own work',
      hidden: false,
    });
    expect(
      nemanja?.originalUrl.startsWith('https://upload.wikimedia.org/'),
    ).toBe(true);
    expect(h.media.rows.find((m) => m.entityId === 'pantino')?.thumbUrl).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pantino_map.png/960px-Pantino_map.png',
    );
  });

  it('a rerun creates no duplicates', async () => {
    const h = syncHarness();
    await h.run();
    const second = await h.run();

    expect(second.status).toBe('succeeded');
    expect(second.stats).toMatchObject({
      linksCreated: 0,
      imagesAttached: 0,
      suggestionsCreated: 0,
    });
    expect(h.suggestions.all()).toHaveLength(4);
    expect(h.media.rows).toHaveLength(3);
  });

  it('never recreates a rejected suggestion, and never re-attaches a hidden image', async () => {
    const h = syncHarness();
    await h.run();
    const life = h.suggestions
      .all()
      .find((s) => s.kind === 'field' && s.entityId === 'sava');
    await h.reject.execute(life?.id ?? '', 'admin@example.com');
    const image = h.media.rows.find((m) => m.entityId === 'nemanja');
    await h.media.setHidden(image?.id ?? '', true);

    const second = await h.run();

    expect(second.stats.suggestionsCreated).toBe(0);
    const savaLife = h.suggestions
      .all()
      .filter((s) => s.kind === 'field' && s.entityId === 'sava');
    expect(savaLife.map((s) => s.status)).toEqual(['rejected']);
    expect(
      h.media.rows.filter((m) => m.entityId === 'nemanja').map((m) => m.hidden),
    ).toEqual([true]);
  });

  it('refreshes attribution of stored images on the next run', async () => {
    const h = syncHarness();
    await h.run();
    h.commons.images.set(
      'Stefan Nemanja.jpg',
      commonsImage('Stefan Nemanja.jpg', {
        artistHtml:
          'Unknown author<span style="display: none;">Unknown author</span>',
      }),
    );

    const second = await h.run();

    expect(second.stats.imagesAttached).toBe(0);
    expect(h.media.rows.find((m) => m.entityId === 'nemanja')?.artist).toBe(
      'Unknown author',
    );
  });

  it('attaches one coat of arms and one flag per record, of the period that fits its years', async () => {
    const h = syncHarness();
    const dated = (
      file: string,
      startYear: number | null,
      endYear: number | null,
    ) => ({ file, startYear, endYear, preferred: false });
    // eras/raska is 1166–1217.
    patchItem(h, 'Q8', {
      image: 'Raska map.png',
      coatsOfArms: [
        dated('Serbian Empire arms.svg', 1346, 1371),
        dated('Raska arms.svg', 1166, 1217),
      ],
      flags: [dated('Raska flag.svg', null, null)],
    });
    // people/nemanja reigned 1166–1196; the second value is preferred, so it wins regardless.
    patchItem(h, 'Q1', {
      coatsOfArms: [
        dated('Nemanja arms (1166–1196).svg', 1166, 1196),
        {
          ...dated('Nemanja arms (preferred).svg', null, null),
          preferred: true,
        },
      ],
    });
    // dynasties/nemanjic: the same file is both its image (P18) and its coat of arms (P94).
    patchItem(h, 'Q6', {
      image: 'Nemanjic arms.svg',
      coatsOfArms: [dated('Nemanjic arms.svg', null, null)],
    });
    for (const file of [
      'Raska map.png',
      'Serbian Empire arms.svg',
      'Raska arms.svg',
      'Raska flag.svg',
      'Nemanja arms (1166–1196).svg',
      'Nemanja arms (preferred).svg',
      'Nemanjic arms.svg',
    ]) {
      h.commons.images.set(
        file,
        commonsImage(file, {
          mime: file.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
        }),
      );
    }

    const run = await h.run();

    expect(run.stats.imagesAttached).toBe(9);
    const attached = h.media.rows
      .map((m) => `${m.entityType}/${m.entityId} ${m.role}: ${m.file}`)
      .sort();
    expect(attached).toEqual([
      'battles/pantino image: Pantino map.png',
      'cities/belgrade image: Belgrade view.jpg',
      'dynasties/nemanjic coat-of-arms: Nemanjic arms.svg',
      'dynasties/nemanjic image: Nemanjic arms.svg',
      'eras/raska coat-of-arms: Raska arms.svg',
      'eras/raska flag: Raska flag.svg',
      'eras/raska image: Raska map.png',
      'people/nemanja coat-of-arms: Nemanja arms (preferred).svg',
      'people/nemanja image: Stefan Nemanja.jpg',
    ]);
  });

  it('never re-attaches a hidden image in any role', async () => {
    const h = syncHarness();
    patchItem(h, 'Q8', {
      coatsOfArms: [
        {
          file: 'Raska arms.svg',
          startYear: null,
          endYear: null,
          preferred: false,
        },
      ],
    });
    h.commons.images.set('Raska arms.svg', commonsImage('Raska arms.svg'));
    await h.run();
    const arms = h.media.rows.find((m) => m.role === 'coat-of-arms');
    await h.media.setHidden(arms?.id ?? '', true);

    const second = await h.run();

    expect(second.stats.imagesAttached).toBe(0);
    expect(
      h.media.rows
        .filter((m) => m.entityId === 'raska')
        .map((m) => [m.role, m.hidden]),
    ).toEqual([['coat-of-arms', true]]);
  });

  it('refreshes the public atlas after a run that attached images, not after one that did not', async () => {
    const h = syncHarness();
    await h.run();
    expect(h.publicAtlas.refreshes).toBe(1);

    await h.run();
    expect(h.publicAtlas.refreshes).toBe(1);
  });

  it('refreshes the public atlas even when the run fails after attaching images', async () => {
    const h = syncHarness();
    h.runs.finish = () => Promise.reject(new Error('database went away'));

    await h.runSync.execute('9b2f6a64-0000-4000-8000-000000000000');

    expect(h.media.rows).toHaveLength(3);
    expect(h.publicAtlas.refreshes).toBe(1);
  });

  it('never re-matches records that already have a link', async () => {
    const h = syncHarness();
    await h.links.save({
      entityType: 'people',
      entityId: 'sava',
      wikipediaTitle: 'Sava',
      wikidataId: null,
      method: 'admin',
      lastSyncedAt: null,
    });
    h.wikipedia.pages.set('Sava', { title: 'Sava', wikidataId: 'Q2' });

    const run = await h.run();

    expect(
      await h.links.find({ entityType: 'people', entityId: 'sava' }),
    ).toMatchObject({
      wikipediaTitle: 'Sava',
      method: 'admin',
      wikidataId: 'Q2',
    });
    expect(run.stats.linksCreated).toBe(6);
  });

  it('a failed Wikidata batch makes the run partial with a warning', async () => {
    const h = syncHarness();
    h.wikidata.failBatches.add(1);

    const run = await h.run();

    expect(run.status).toBe('partial');
    expect(run.stats.warnings).toEqual([
      'Wikidata batch 1 failed: www.wikidata.org/w/api.php: HTTP 503 after 4 attempts',
    ]);
    // Without P31 facts nothing is exact, but the run carries on.
    expect(run.stats.linksCreated).toBe(0);
    expect(run.finishedAt).not.toBeNull();
  });

  it('fails cleanly when the source article cannot be read', async () => {
    const h = syncHarness();
    h.wikipedia.failArticle = true;

    const run = await h.run();

    expect(run.status).toBe('failed');
    expect(run.error).toContain('HTTP 503');
  });

  it('without an LLM the run still succeeds and reports llmEnabled: false', async () => {
    const h = syncHarness({ llm: false });
    const run = await h.run();

    expect(run).toMatchObject({ status: 'succeeded', llmEnabled: false });
    expect(h.extractor.calls).toEqual([]);
    expect(h.suggestions.all().some((s) => s.origin === 'llm')).toBe(false);
  });

  describe('with the LLM step', () => {
    function withExtraction() {
      const h = syncHarness({ llm: true });
      h.extractor.respond('Middle Ages', {
        events: [
          {
            year: '1190',
            text: 'Byzantium defeats Nemanja at the Morava.',
            quote:
              'In 1190 the Byzantine army defeated Nemanja at the Battle of the Morava',
          },
          {
            year: '1201',
            text: 'Invented event.',
            quote: 'In 1190 the Byzantine army defeated Nemanja',
          },
          {
            year: '1166',
            text: 'Nemanja takes power',
            quote: 'Stefan Nemanja took power in Raška in 1166',
          },
        ],
        entities: [
          {
            kind: 'battle',
            name: 'Battle of the Morava',
            wikipediaTitle: 'Battle of the Morava',
          },
          {
            kind: 'person',
            name: 'Stefan Nemanja',
            wikipediaTitle: 'Stefan Nemanja',
          },
          { kind: 'person', name: 'Vukan', wikipediaTitle: 'Vukan Nemanjić' },
        ],
      });
      return h;
    }

    it('turns dated events into era suggestions and missing entities into create drafts', async () => {
      const h = withExtraction();
      const run = await h.run();

      expect(run).toMatchObject({ status: 'succeeded', llmEnabled: true });
      expect(run.stats).toMatchObject({
        llmCalls: 2,
        llmCacheHits: 0,
        llmInputTokens: 1500,
        llmOutputTokens: 220,
      });
      expect(run.stats.llmCostUsd).toBeCloseTo(0.0104, 6);
      expect(h.extractor.calls.map((c) => c.heading)).toEqual([
        '(lead)',
        'Middle Ages',
      ]);
      expect(h.extractor.calls[1].links).toEqual(
        expect.arrayContaining(['Battle of the Morava']),
      );

      const llm = h.suggestions.all().filter((s) => s.origin === 'llm');
      // 1201 is not in the text; the 1166 event already exists on the era.
      expect(llm.filter((s) => s.kind === 'event').map(summary)).toEqual([
        {
          kind: 'event',
          ref: 'eras/raska',
          proposal: {
            eraId: 'raska',
            event: {
              year: '1190',
              text: 'Byzantium defeats Nemanja at the Morava.',
            },
          },
        },
      ]);
      expect(llm.find((s) => s.kind === 'event')?.evidence).toBe(
        'In 1190 the Byzantine army defeated Nemanja at the Battle of the Morava',
      );

      const creates = llm.filter((s) => s.kind === 'create');
      expect(creates.map((s) => s.proposal)).toEqual([
        {
          resource: 'battles',
          wikipediaTitle: 'Battle of the Morava',
          draft: {
            id: 'battle-of-morava-1190',
            name: 'Battle of the Morava',
            year: 1190,
            dateLabel: '1190',
            eraId: 'raska',
            lon: 21.95,
            lat: 43.6,
            summary:
              'The Battle of the Morava was fought in 1190 between Byzantium and Serbia.',
          },
        },
        // "Vukan Nemanjić" is not one of the section's links, so it carries no title.
        {
          resource: 'people',
          wikipediaTitle: null,
          draft: { id: 'vukan', name: 'Vukan' },
        },
      ]);
    });

    it('create drafts only use *CreateSchema keys with valid values', async () => {
      const h = withExtraction();
      await h.run();
      const schemas = {
        people: personCreateSchema,
        battles: battleCreateSchema,
        places: placeCreateSchema,
      };

      for (const suggestion of h.suggestions
        .all()
        .filter((s) => s.kind === 'create')) {
        if (suggestion.kind !== 'create') {
          continue;
        }
        const shape: Record<
          string,
          { safeParse(v: unknown): { success: boolean } }
        > = schemas[suggestion.proposal.resource].shape;
        for (const [key, value] of Object.entries(suggestion.proposal.draft)) {
          expect(Object.keys(shape)).toContain(key);
          expect(shape[key].safeParse(value).success).toBe(true);
        }
      }
    });

    it('an unchanged article hits the extraction cache and costs nothing', async () => {
      const h = withExtraction();
      await h.run();
      const callsAfterFirst = h.extractor.calls.length;

      const second = await h.run();

      expect(h.extractor.calls.length).toBe(callsAfterFirst);
      expect(second.stats).toMatchObject({
        llmCalls: 0,
        llmCacheHits: 2,
        llmCostUsd: 0,
        suggestionsCreated: 0,
      });
    });

    it('a refused section is skipped with a warning (partial)', async () => {
      const h = withExtraction();
      h.extractor.outcomes.set('Middle Ages', {
        kind: 'refused',
        usage: {
          inputTokens: 900,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          costUsd: 0.0036,
        },
      });

      const run = await h.run();

      expect(run.status).toBe('partial');
      expect(run.stats.warnings).toEqual([
        'Section "Middle Ages" skipped: the model refused',
      ]);
      expect(h.cache.entries.size).toBe(1); // only the lead was cached
    });

    it('feeds the capped section text and its own links to the extractor', async () => {
      const h = withExtraction();
      await h.run();
      expect(h.extractor.calls[1].text).toContain(MIDDLE_AGES_TEXT);
      expect(h.extractor.calls[1].text).toContain('Nemanjić state');
    });
  });

  describe('with several sources', () => {
    const WEB_URL = 'https://history.example/nemanja';
    const WEB_LEAD =
      'Stefan Nemanja was the Grand Prince of the Serbian state of Raška from 1166 until 1196. ' +
      'He united the Serbian lands, built monasteries across his realm and founded a dynasty that ruled Serbia for two centuries, ' +
      'and his legacy shaped the Serbian church and state long after his death at the monastery of Hilandar.';
    const WEB_ABDICATION =
      'In 1196 Stefan Nemanja abdicated in favour of his son Stefan and became a monk under the name Simeon. ' +
      'He spent his last years at Studenica and then on Mount Athos, where together with his son Sava he restored the monastery of Hilandar ' +
      'as a centre of Serbian learning and spiritual life for the centuries that followed.';
    const WEB_HTML = `<!DOCTYPE html><html><head><title>Stefan Nemanja</title></head><body>
<nav><a href="/">Home</a></nav>
<article>
  <p>${WEB_LEAD}</p>
  <h2>Abdication</h2>
  <p>${WEB_ABDICATION}</p>
</article>
</body></html>`;

    function twoSources(options: { llm?: boolean } = {}) {
      const h = syncHarness({
        ...options,
        sources: [...DEFAULT_SOURCES, { url: WEB_URL, label: 'Nemanja' }],
      });
      h.webPages.html(WEB_URL, WEB_HTML);
      return h;
    }

    it('reads every enabled source; web sections reach the extractor, only Wikipedia links reach the matcher', async () => {
      const h = twoSources({ llm: true });
      h.extractor.respond('Abdication', {
        events: [
          {
            year: '1196',
            text: 'Nemanja abdicates and becomes a monk.',
            quote:
              'In 1196 Stefan Nemanja abdicated in favour of his son Stefan and became a monk',
          },
        ],
        entities: [],
      });

      const run = await h.run();

      expect(run.status).toBe('succeeded');
      expect(run.stats).toMatchObject({
        sectionsRead: 4, // 2 Wikipedia + lead and "Abdication" from the web page
        // Same as with the Wikipedia source alone: the web page adds no candidate links.
        linksCreated: 7,
        entitiesMatched: 8,
        imagesAttached: 3,
        llmCalls: 4,
        warnings: [],
      });
      expect(h.webPages.requested).toEqual([WEB_URL]);
      expect(h.extractor.calls.map((c) => c.heading)).toEqual([
        '(lead)',
        'Middle Ages',
        '(lead)',
        'Abdication',
      ]);
      // Web sections carry no links (no section-links lookup, no titles kept).
      expect(h.extractor.calls[2].links).toEqual([]);
      expect(h.extractor.calls[3].links).toEqual([]);
      expect(h.extractor.calls[3].text).toContain('In 1196 Stefan Nemanja');

      const event = h.suggestions
        .all()
        .find((s) => s.kind === 'event' && s.origin === 'llm');
      expect(event).toMatchObject({
        entityType: 'eras',
        entityId: 'raska',
        sourceUrl: WEB_URL,
        proposal: {
          eraId: 'raska',
          event: {
            year: '1196',
            text: 'Nemanja abdicates and becomes a monk.',
          },
        },
      });

      for (const url of [HISTORY_OF_SERBIA_URL, WEB_URL]) {
        expect(h.sources.byUrl(url)).toMatchObject({
          lastStatus: 'ok',
          lastError: null,
          lastReadAt: expect.any(String),
        });
      }
    });

    it('a source that fails is recorded on its row and makes the run partial', async () => {
      const h = twoSources();
      h.webPages.pages.clear();

      const run = await h.run();

      expect(run.status).toBe('partial');
      expect(run.error).toBeNull();
      expect(run.stats.warnings).toEqual([
        `source ${WEB_URL} failed: history.example: HTTP 404`,
      ]);
      expect(run.stats).toMatchObject({ sectionsRead: 2, linksCreated: 7 });
      expect(h.sources.byUrl(WEB_URL)).toMatchObject({
        lastStatus: 'error',
        lastError: 'history.example: HTTP 404',
        lastReadAt: expect.any(String),
      });
      expect(h.sources.byUrl(HISTORY_OF_SERBIA_URL)).toMatchObject({
        lastStatus: 'ok',
        lastError: null,
      });
    });

    it('fails the run when every source fails', async () => {
      const h = twoSources();
      h.webPages.pages.clear();
      h.wikipedia.failArticle = true;

      const run = await h.run();

      expect(run.status).toBe('failed');
      expect(run.error).toContain('every sync source failed');
      expect(run.error).toContain('HTTP 503');
      expect(run.stats.warnings).toHaveLength(2);
      expect(h.links.rows.size).toBe(0);
      expect([...h.sources.rows.values()].map((s) => s.lastStatus)).toEqual([
        'error',
        'error',
      ]);
    });

    it('fails the run when no source is enabled, without reading anything', async () => {
      const none = syncHarness({ sources: [] });
      expect(await none.run()).toMatchObject({
        status: 'failed',
        error: NO_ENABLED_SOURCES,
      });

      const disabled = twoSources();
      for (const source of disabled.sources.rows.values()) {
        await disabled.sources.update(source.id, { enabled: false });
      }
      const run = await disabled.run();
      expect(run).toMatchObject({
        status: 'failed',
        error: NO_ENABLED_SOURCES,
      });
      expect(disabled.webPages.requested).toEqual([]);
      expect(
        [...disabled.sources.rows.values()].map((s) => s.lastReadAt),
      ).toEqual([null, null]);
    });

    it('reads the sources in sort order', async () => {
      const h = twoSources({ llm: true });
      const web = h.sources.byUrl(WEB_URL);
      const wikipedia = h.sources.byUrl(HISTORY_OF_SERBIA_URL);
      await h.sources.update(web?.id ?? '', { sort: 0 });
      await h.sources.update(wikipedia?.id ?? '', { sort: 5 });

      await h.run();

      expect(h.extractor.calls.map((c) => c.heading)).toEqual([
        '(lead)',
        'Abdication',
        '(lead)',
        'Middle Ages',
      ]);
    });
  });
});
