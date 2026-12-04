// A small "History of Serbia" world for the wiki-sync tests, built on sampleAtlas():
// eras raska; people nemanja, sava; battle pantino; dynasty nemanjic; cities belgrade, ras; place studenica.
import type { AppConfig } from '../../src/shared/config/app-config.js';
import type { ArticleSource } from '../../src/modules/wiki-sync/application/ports/wikimedia.ports.js';
import {
  commonsImage,
  facts,
  FakeCommonsClient,
  FakeWikidataClient,
  FakeWikipediaClient,
} from './wiki-sync-fakes.js';

export const MIDDLE_AGES_TEXT = [
  'Stefan Nemanja took power in Raška in 1166 and founded the Nemanjić dynasty.',
  'In 1190 the Byzantine army defeated Nemanja at the Battle of the Morava, but he kept his lands.',
  'His son Sava became the first Serbian archbishop.',
].join(' ');

export const ARTICLE: ArticleSource = {
  title: 'History of Serbia',
  extract: [
    'The history of Serbia covers the land from antiquity to the present.',
    '',
    '== Middle Ages ==',
    MIDDLE_AGES_TEXT,
    '',
    '=== Nemanjić state ===',
    'The dynasty ruled for two centuries.',
    '',
    '== References ==',
    'Fine, John V. A. (1994). The Late Medieval Balkans.',
  ].join('\n'),
  links: [
    'Stefan Nemanja',
    'Saint Sava',
    'Battle of Pantino',
    'Belgrade',
    'Ras (fortress)',
    'Studenica Monastery',
    'House of Nemanjić',
    'Grand Principality of Serbia',
    'Battle of the Morava',
    'Serbia',
  ],
  sections: [
    { index: 1, level: 2, heading: 'Middle Ages' },
    { index: 2, level: 3, heading: 'Nemanjić state' },
    { index: 3, level: 2, heading: 'References' },
  ],
};

export const SECTION_LINKS = [
  'Stefan Nemanja',
  'Saint Sava',
  'Battle of the Morava',
  'Raška (region)',
];

export function wikiWorld(): {
  wikipedia: FakeWikipediaClient;
  wikidata: FakeWikidataClient;
  commons: FakeCommonsClient;
} {
  const wikipedia = new FakeWikipediaClient(structuredClone(ARTICLE));
  const page = (
    query: string,
    title: string,
    wikidataId: string | null,
    extra: object = {},
  ): void => {
    wikipedia.pages.set(query, { title, wikidataId, ...extra });
  };
  page('Stefan Nemanja', 'Stefan Nemanja', 'Q1');
  page('Saint Sava', 'Saint Sava', 'Q2');
  page('Battle of Pantino', 'Battle of Pantino', 'Q3', {
    pageImage: 'Pantino_map.png',
  });
  page('Belgrade', 'Belgrade', 'Q4');
  page('Ras', 'Ras', 'Q90', { disambiguation: true });
  page('Ras (fortress)', 'Ras (fortress)', 'Q5');
  // No page under the bare name "Studenica": the place is only reachable through an article link (a suggestion).
  page('Studenica Monastery', 'Studenica Monastery', 'Q7');
  page('House of Nemanjić', 'House of Nemanjić', 'Q6');
  page('Grand Principality of Raška', 'Grand Principality of Serbia', 'Q8');
  page('Grand Principality of Serbia', 'Grand Principality of Serbia', 'Q8');
  page('Battle of the Morava', 'Battle of the Morava', 'Q9');
  page('Serbia', 'Serbia', 'Q403');
  wikipedia.sectionLinks.set(1, [...SECTION_LINKS]);
  wikipedia.summaries.set('Battle of the Morava', {
    title: 'Battle of the Morava',
    description: '1190 battle',
    extract:
      'The Battle of the Morava was fought in 1190 between Byzantium and Serbia.',
  });

  const wikidata = new FakeWikidataClient();
  const item = (id: string, partial: Parameters<typeof facts>[1]): void => {
    wikidata.items.set(id, facts(id, partial));
  };
  item('Q1', {
    instanceOf: ['Q5'],
    birthYear: 1113,
    deathYear: 1199,
    image: 'Stefan Nemanja.jpg',
    cyrillicNames: ['Стефан Немања'],
  });
  // sava: life "1174–1236" in the atlas; Wikidata says 1175.
  item('Q2', {
    instanceOf: ['Q5'],
    birthYear: 1175,
    deathYear: 1236,
    cyrillicNames: ['Сава Немањић', 'Свети Сава'],
  });
  // pantino: atlas pin 20.9, 42.9; Wikidata about 5 km east.
  item('Q3', {
    instanceOf: ['Q178561'],
    pointInTime: 1168,
    coordinates: { lon: 20.96, lat: 42.9 },
  });
  // belgrade: atlas 20.46, 44.82; Wikidata under 1 km away, so no suggestion.
  item('Q4', {
    instanceOf: ['Q5119', 'Q515'],
    coordinates: { lon: 20.4612, lat: 44.8125 },
    image: 'Belgrade view.jpg',
  });
  // ras: fortress, far from the atlas pin; its image is not free.
  item('Q5', {
    instanceOf: ['Q57821'],
    coordinates: { lon: 20.48, lat: 43.2 },
    image: 'Ras fortress.jpg',
  });
  item('Q6', { instanceOf: ['Q171541'] });
  item('Q7', {
    instanceOf: ['Q44613'],
    coordinates: { lon: 20.531, lat: 43.486 },
  });
  item('Q8', { instanceOf: ['Q3024240'] });
  item('Q9', {
    instanceOf: ['Q178561'],
    pointInTime: 1190,
    coordinates: { lon: 21.95, lat: 43.6 },
  });
  item('Q90', { instanceOf: ['Q4167410'] });
  item('Q403', { instanceOf: ['Q3624078'], coordinates: { lon: 21, lat: 44 } });

  const commons = new FakeCommonsClient();
  for (const file of ['Stefan Nemanja.jpg', 'Belgrade view.jpg']) {
    commons.images.set(file, commonsImage(file));
  }
  // Commons now returns thumbnails on thumb.wikimedia.org with tracking parameters.
  commons.images.set(
    'Pantino map.png',
    commonsImage('Pantino map.png', {
      thumbUrl:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Pantino_map.png/960px-Pantino_map.png?utm_source=commons.wikimedia.org',
    }),
  );
  commons.images.set(
    'Ras fortress.jpg',
    commonsImage('Ras fortress.jpg', {
      licenseShortName: 'Fair use',
      nonFree: true,
    }),
  );
  return { wikipedia, wikidata, commons };
}

export function testConfig(
  overrides: Partial<AppConfig['wikiSync']> = {},
): AppConfig {
  return {
    databaseUrl: 'postgresql://unused:unused@localhost:1/unused',
    port: 0,
    jwt: { secret: 'x'.repeat(32), ttlSeconds: 3600 },
    revalidation: null,
    corsOrigins: [],
    wikiSync: {
      enabled: false,
      cron: '0 3 1 * *',
      userAgent: 'SrbijaKrozVekove-test/0.1 (https://example.org)',
      staleMinutes: 60,
      ...overrides,
    },
    llm: {
      apiKey: null,
      model: 'claude-test',
      effort: 'medium',
      prices: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    },
  };
}
