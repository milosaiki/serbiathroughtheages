import {
  facts,
  FakeCommonsClient,
  FakeWikidataClient,
  FakeWikipediaClient,
} from '../../../../../test/support/wiki-sync-fakes.js';
import { ARTICLE } from '../../../../../test/support/wiki-sync-fixtures.js';
import { RunStatsRecorder } from '../../domain/sync-run.js';
import type { WikiLinkRecord } from '../ports/repositories.port.js';
import { RunLookups } from '../run-lookups.js';
import { EntityMatcher, type Matchable } from './entity-matcher.service.js';

// Fixture: a slice of the real atlas with the awkward cases.
const ITEMS: Matchable[] = [
  {
    ref: { entityType: 'battles', entityId: 'kosovo1389' },
    subject: {
      kind: 'battle',
      name: 'Battle of Kosovo',
      years: { from: 1389, to: 1389 },
    },
  },
  {
    ref: { entityType: 'battles', entityId: 'belgrade1456' },
    subject: {
      kind: 'battle',
      name: 'Siege of Belgrade',
      years: { from: 1456, to: 1456 },
    },
  },
  {
    ref: { entityType: 'battles', entityId: 'belgrade1521' },
    subject: {
      kind: 'battle',
      name: 'Siege of Belgrade',
      years: { from: 1521, to: 1521 },
    },
  },
  {
    ref: { entityType: 'people', entityId: 'lazar' },
    subject: { kind: 'person', name: 'Prince Lazar', years: null },
  },
  {
    ref: { entityType: 'people', entityId: 'marko' },
    subject: { kind: 'person', name: 'Marko', years: null },
  },
  {
    ref: { entityType: 'places', entityId: 'pec' },
    subject: { kind: 'place', name: 'Patriarchate of Peć', years: null },
  },
  {
    ref: { entityType: 'cities', entityId: 'nis' },
    subject: { kind: 'city', name: 'Niš', years: null },
  },
  {
    ref: { entityType: 'cities', entityId: 'nis2' },
    subject: { kind: 'city', name: 'Nis', years: null },
  },
];

const LINKS = [
  'Battle of Kosovo',
  'Siege of Belgrade (1456)',
  'Lazar of Serbia',
  'Lazar Branković',
  'Kosovo',
  'Niš',
];

function setup() {
  const wikipedia = new FakeWikipediaClient(ARTICLE);
  const wikidata = new FakeWikidataClient();
  const set = (
    query: string,
    title: string,
    qid: string,
    p31: string[],
    extra: object = {},
  ): void => {
    wikipedia.pages.set(query, { title, wikidataId: qid, ...extra });
    wikidata.items.set(
      qid,
      facts(qid, {
        instanceOf: p31,
        coordinates:
          p31.includes('Q515') || p31.includes('Q6256')
            ? { lon: 21, lat: 43 }
            : null,
      }),
    );
  };
  set('Battle of Kosovo', 'Battle of Kosovo', 'Q1', ['Q178561']);
  set('Siege of Belgrade', 'Siege of Belgrade', 'Q2', ['Q4167410'], {
    disambiguation: true,
  });
  set('Siege of Belgrade (1456)', 'Siege of Belgrade (1456)', 'Q3', [
    'Q188055',
  ]);
  set('Prince Lazar', 'Lazar of Serbia', 'Q4', ['Q5']);
  set('Lazar of Serbia', 'Lazar of Serbia', 'Q4', ['Q5']);
  set('Lazar Branković', 'Lazar Branković', 'Q5', ['Q5']);
  set('Marko', 'Marko', 'Q6', ['Q202444']); // a given-name page, not a human
  set('Kosovo', 'Kosovo', 'Q7', ['Q6256']);
  set('Patriarchate of Peć', 'Patriarchate of Peć', 'Q8', ['Q44613'], {
    fragment: null,
  });
  set('Niš', 'Niš', 'Q9', ['Q515']);
  set('Nis', 'Niš', 'Q9', ['Q515']);
  const lookups = new RunLookups(
    wikipedia,
    wikidata,
    new FakeCommonsClient(),
    new RunStatsRecorder(),
  );
  return { lookups, wikipedia };
}

function byRef<T extends { entityType: string; entityId: string | null }>(
  items: T[],
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const item of items) {
    (out[`${item.entityType}/${item.entityId}`] ??= []).push(item);
  }
  return out;
}

describe('EntityMatcher (fixtures)', () => {
  it('applies the exact rule and queues the rest', async () => {
    const { lookups } = setup();
    const existing: WikiLinkRecord[] = [];

    const result = await new EntityMatcher().match(
      ITEMS,
      existing,
      LINKS,
      lookups,
    );

    const links = Object.fromEntries(
      result.links.map((l) => [
        `${l.entityType}/${l.entityId}`,
        l.wikipediaTitle,
      ]),
    );
    expect(links).toEqual({
      'battles/kosovo1389': 'Battle of Kosovo',
      'battles/belgrade1456': 'Siege of Belgrade (1456)', // year disambiguator matches
      'places/pec': 'Patriarchate of Peć',
      // The name redirects to a whole article whose P31 fits: exact.
      'people/lazar': 'Lazar of Serbia',
    });

    const suggestions = byRef(result.suggestions);
    // The 1456 page is neither exact nor suggested for the 1521 siege (its year disambiguator conflicts).
    expect(suggestions['battles/belgrade1521']).toBeUndefined();
    // Linked exactly, so no suggestions ("Lazar Branković" shares one token only anyway).
    expect(suggestions['people/lazar']).toBeUndefined();
    // A non-human page is never proposed for a person; "Kosovo" (a country) is never proposed for a battle.
    expect(suggestions['people/marko']).toBeUndefined();
    expect(
      result.suggestions.some(
        (s) => s.kind === 'link' && s.proposal.wikipediaTitle === 'Kosovo',
      ),
    ).toBe(false);
    // Two cities claiming the same page: neither is auto-linked, both are suggested.
    expect(suggestions['cities/nis']).toHaveLength(1);
    expect(suggestions['cities/nis2']).toHaveLength(1);
    expect(result.matched).toBe(6);
  });

  it('a redirect from the name to a section (with a fragment) is not exact', async () => {
    const { lookups, wikipedia } = setup();
    wikipedia.pages.set('Prince Lazar', { title: 'Lazar of Serbia', wikidataId: 'Q4', fragment: 'Family' });
    const lazar = ITEMS.filter((i) => i.ref.entityId === 'lazar');

    const result = await new EntityMatcher().match(lazar, [], [], lookups);

    expect(result.links).toEqual([]);
    expect(result.suggestions).toEqual([]);
  });

  it('never re-matches a linked record, and does not auto-link a page another record already holds', async () => {
    const { lookups } = setup();
    const existing: WikiLinkRecord[] = [
      {
        entityType: 'battles',
        entityId: 'kosovo1389',
        wikipediaTitle: 'Kosovo',
        wikidataId: 'Q7',
        method: 'admin',
        lastSyncedAt: null,
      },
      {
        entityType: 'cities',
        entityId: 'nis2',
        wikipediaTitle: 'Niš',
        wikidataId: 'Q9',
        method: 'accepted',
        lastSyncedAt: null,
      },
    ];

    const result = await new EntityMatcher().match(
      ITEMS,
      existing,
      LINKS,
      lookups,
    );

    expect(
      result.links.some(
        (l) => l.entityId === 'kosovo1389' || l.entityId === 'nis2',
      ),
    ).toBe(false);
    expect(result.suggestions.some((s) => s.entityId === 'kosovo1389')).toBe(
      false,
    );
    expect(result.links.some((l) => l.entityId === 'nis')).toBe(false);
    expect(byRef(result.suggestions)['cities/nis']).toHaveLength(1);
  });
});
