import { facts } from '../../../../test/support/wiki-sync-fakes.js';
import {
  isExactMatch,
  isLinkablePage,
  p31Conflicts,
  p31Fits,
  titleMatchesName,
  yearQualifierConflicts,
} from './matching.js';
import type { ResolvedPage } from './wiki-page.js';

function page(title: string, extra: Partial<ResolvedPage> = {}): ResolvedPage {
  return {
    query: title,
    title,
    exists: true,
    redirected: false,
    fragment: null,
    disambiguation: false,
    wikidataId: 'Q1',
    pageImage: null,
    ...extra,
  };
}

describe('P31 fit per kind', () => {
  it('person → Q5 only', () => {
    expect(p31Fits('person', facts('Q1', { instanceOf: ['Q5'] }))).toBe(true);
    expect(p31Fits('person', facts('Q1', { instanceOf: ['Q202444'] }))).toBe(
      false,
    );
  });

  it('battle → battle or siege', () => {
    expect(p31Fits('battle', facts('Q1', { instanceOf: ['Q178561'] }))).toBe(
      true,
    );
    expect(p31Fits('battle', facts('Q1', { instanceOf: ['Q188055'] }))).toBe(
      true,
    );
    expect(p31Fits('battle', facts('Q1', { instanceOf: ['Q645883'] }))).toBe(
      false,
    );
  });

  it('city/place → a geographic or building class, or any non-person item with coordinates', () => {
    expect(p31Fits('city', facts('Q1', { instanceOf: ['Q515'] }))).toBe(true);
    expect(p31Fits('place', facts('Q1', { instanceOf: ['Q44613'] }))).toBe(
      true,
    );
    expect(
      p31Fits(
        'place',
        facts('Q1', {
          instanceOf: ['Q999999'],
          coordinates: { lon: 20, lat: 44 },
        }),
      ),
    ).toBe(true);
    expect(
      p31Fits(
        'place',
        facts('Q1', {
          instanceOf: ['Q178561'],
          coordinates: { lon: 20, lat: 44 },
        }),
      ),
    ).toBe(false);
    expect(p31Fits('city', facts('Q1', { instanceOf: ['Q999999'] }))).toBe(
      false,
    );
  });

  it('dynasty → dynasty or family', () => {
    expect(p31Fits('dynasty', facts('Q1', { instanceOf: ['Q171541'] }))).toBe(
      true,
    );
    expect(p31Fits('dynasty', facts('Q1', { instanceOf: ['Q13417114'] }))).toBe(
      true,
    );
    expect(p31Fits('dynasty', facts('Q1', { instanceOf: ['Q5'] }))).toBe(false);
  });

  it('disambiguation and list pages never fit', () => {
    expect(
      p31Fits(
        'place',
        facts('Q1', {
          instanceOf: ['Q4167410'],
          coordinates: { lon: 20, lat: 44 },
        }),
      ),
    ).toBe(false);
  });

  it('conflicts only when the page is clearly another kind of thing', () => {
    expect(
      p31Conflicts('person', facts('Q1', { instanceOf: ['Q202444'] })),
    ).toBe(true);
    expect(p31Conflicts('battle', facts('Q1', { instanceOf: ['Q515'] }))).toBe(
      true,
    );
    expect(
      p31Conflicts('battle', facts('Q1', { instanceOf: ['Q645883'] })),
    ).toBe(false); // military operation: suggest
    expect(
      p31Conflicts(
        'era',
        facts('Q1', {
          instanceOf: ['Q999999'],
          coordinates: { lon: 20, lat: 44 },
        }),
      ),
    ).toBe(false);
    expect(p31Conflicts('city', facts('Q1', { instanceOf: ['Q5'] }))).toBe(
      true,
    );
  });
});

describe('exact title rule', () => {
  it('equal after normalisation', () => {
    expect(
      titleMatchesName('Battle of the Maritsa', 'Battle of Maritsa', {
        from: 1371,
        to: 1371,
      }),
    ).toBe(true);
    expect(titleMatchesName('Prince Lazar', 'Lazar of Serbia', null)).toBe(
      false,
    );
  });

  it('a year disambiguator must equal the battle year, or fall in the era span', () => {
    const y = (year: number) => ({ from: year, to: year });
    expect(
      titleMatchesName(
        'Siege of Belgrade',
        'Siege of Belgrade (1456)',
        y(1456),
      ),
    ).toBe(true);
    expect(
      titleMatchesName(
        'Siege of Belgrade',
        'Siege of Belgrade (1456)',
        y(1521),
      ),
    ).toBe(false);
    expect(
      titleMatchesName('Kingdom of Serbia', 'Kingdom of Serbia (1217–1346)', {
        from: 1217,
        to: 1282,
      }),
    ).toBe(true);
    expect(
      titleMatchesName('Kingdom of Serbia', 'Kingdom of Serbia (1718–1739)', {
        from: 1835,
        to: 1912,
      }),
    ).toBe(false);
    expect(
      titleMatchesName('Siege of Belgrade', 'Siege of Belgrade (1456)', null),
    ).toBe(false);
    expect(titleMatchesName('Ras', 'Ras (fortress)', null)).toBe(true);
  });

  it('a conflicting year disambiguator rules a page out even as a suggestion', () => {
    expect(
      yearQualifierConflicts('Siege of Belgrade (1456)', {
        from: 1521,
        to: 1521,
      }),
    ).toBe(true);
    expect(
      yearQualifierConflicts('Siege of Belgrade (1456)', {
        from: 1456,
        to: 1456,
      }),
    ).toBe(false);
    expect(
      yearQualifierConflicts('Republic of Serbia (1992–2006)', {
        from: 1992,
        to: 2026,
      }),
    ).toBe(false);
    expect(yearQualifierConflicts('Siege of Belgrade (1456)', null)).toBe(
      false,
    );
    expect(yearQualifierConflicts('Ras (fortress)', { from: 1, to: 2 })).toBe(
      false,
    );
  });

  it('needs a linkable page and fitting P31', () => {
    const subject = {
      kind: 'person' as const,
      name: 'Stefan Nemanja',
      years: null,
    };
    const human = facts('Q1', { instanceOf: ['Q5'] });
    expect(isExactMatch(subject, page('Stefan Nemanja'), human)).toBe(true);
    expect(isExactMatch(subject, page('Stefan Nemanja'), null)).toBe(false);
    expect(
      isExactMatch(
        subject,
        page('Stefan Nemanja'),
        facts('Q1', { instanceOf: ['Q4167410'] }),
      ),
    ).toBe(false);
    expect(
      isExactMatch(
        subject,
        page('Stefan Nemanja', { disambiguation: true }),
        human,
      ),
    ).toBe(false);
    expect(
      isExactMatch(
        subject,
        page('Stefan Nemanja', { fragment: 'Life' }),
        human,
      ),
    ).toBe(false);
    expect(isLinkablePage(page('X', { exists: false }))).toBe(false);
  });

  it('a redirect from the exact name to a whole article is exact; to a section it is not', () => {
    const subject = { kind: 'person' as const, name: 'Prince Lazar', years: null };
    const human = facts('Q1', { instanceOf: ['Q5'] });
    const redirect = page('Lazar of Serbia', { query: 'Prince Lazar', redirected: true });
    expect(isExactMatch(subject, redirect, human)).toBe(true);
    expect(isExactMatch(subject, { ...redirect, fragment: 'Family' }, human)).toBe(false);
    expect(isExactMatch(subject, { ...redirect, disambiguation: true }, human)).toBe(false);
    expect(isExactMatch(subject, redirect, facts('Q1', { instanceOf: ['Q202444'] }))).toBe(false);
    // An article link that is not the name itself does not get the redirect allowance.
    expect(isExactMatch(subject, page('Lazar of Serbia', { query: 'Knez Lazar', redirected: true }), human)).toBe(false);
  });
});
