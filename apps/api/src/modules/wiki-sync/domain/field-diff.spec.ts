import { facts } from '../../../../test/support/wiki-sync-fakes.js';
import {
  coordinatesDiffer,
  diffAgainstWikidata,
  distanceKm,
  parseLife,
  proposeLife,
} from './field-diff.js';

describe('coordinates (about 1 km tolerance)', () => {
  it('measures great-circle distance', () => {
    expect(
      distanceKm({ lon: 20.46, lat: 44.82 }, { lon: 20.46, lat: 44.83 }),
    ).toBeCloseTo(1.112, 2);
  });

  it('differs only beyond 1 km, or when the current value is missing', () => {
    expect(
      coordinatesDiffer(
        { lon: 20.46, lat: 44.82 },
        { lon: 20.4612, lat: 44.8125 },
      ),
    ).toBe(false);
    expect(
      coordinatesDiffer(
        { lon: 20.46, lat: 44.82 },
        { lon: 20.46, lat: 44.835 },
      ),
    ).toBe(true);
    expect(coordinatesDiffer(null, { lon: 20, lat: 44 })).toBe(true);
  });

  it('proposes rounded coordinates for battles, places and cities', () => {
    const changes = diffAgainstWikidata(
      { entityType: 'battles', year: 1389, lon: null, lat: null },
      facts('Q1', {
        pointInTime: 1389,
        coordinates: { lon: 21.123456, lat: 42.654321 },
      }),
    );
    expect(changes).toEqual([
      {
        field: 'coordinates',
        current: null,
        proposed: { lon: 21.1235, lat: 42.6543 },
      },
    ]);
  });
});

describe('years must differ exactly', () => {
  it('battle year against P585, else P580', () => {
    const battle = {
      entityType: 'battles' as const,
      year: 1389,
      lon: 21,
      lat: 42,
    };
    expect(
      diffAgainstWikidata(battle, facts('Q1', { pointInTime: 1389 })),
    ).toEqual([]);
    expect(
      diffAgainstWikidata(battle, facts('Q1', { pointInTime: 1388 })),
    ).toEqual([{ field: 'year', current: 1389, proposed: 1388 }]);
    expect(
      diffAgainstWikidata(
        battle,
        facts('Q1', { startYear: 1388, endYear: 1390 }),
      ),
    ).toEqual([]);
    expect(
      diffAgainstWikidata(battle, facts('Q1', { startYear: 1380 })),
    ).toEqual([{ field: 'year', current: 1389, proposed: 1380 }]);
  });

  it('parses life labels and ignores imprecise parts', () => {
    expect(parseLife('c. 1329–1389')).toMatchObject({
      birth: { year: 1329 },
      death: { year: 1389 },
    });
    expect(parseLife('c. 1165 – after 1207')).toMatchObject({
      birth: { year: 1165 },
      death: null,
    });
    expect(parseLife('1174/75–1236')).toMatchObject({
      birth: null,
      death: { year: 1236 },
    });
    expect(parseLife('c. 1360s–1426')).toMatchObject({
      birth: null,
      death: { year: 1426 },
    });
    expect(parseLife('b. 1945')).toMatchObject({
      birth: { year: 1945 },
      death: null,
    });
    expect(parseLife('d. 1389')).toMatchObject({
      birth: null,
      death: { year: 1389 },
    });
    expect(parseLife('fl. 1208–1243')).toEqual({ birth: null, death: null });
  });

  it('proposes a life label that keeps the curated wording', () => {
    expect(proposeLife('c. 1329–1389', 1329, 1389)).toBeNull();
    expect(proposeLife('c. 1329–1389', 1331, 1389)).toBe('c. 1331–1389');
    expect(proposeLife('c. 1335 – after 1395', 1335, 1399)).toBeNull();
    expect(proposeLife('1377–1427', 1377, 1428)).toBe('1377–1428');
    expect(proposeLife('fl. 1208–1243', 1200, 1250)).toBeNull();
    expect(proposeLife('1377–1427', null, null)).toBeNull();
  });
});

describe('nameCyr', () => {
  const person = {
    entityType: 'people' as const,
    nameCyr: 'Кнез Лазар',
    life: 'c. 1329–1389',
  };

  it('accepts the Serbian label or any Cyrillic alias', () => {
    expect(
      diffAgainstWikidata(
        person,
        facts('Q1', { cyrillicNames: ['Лазар Хребељановић', 'Кнез Лазар'] }),
      ),
    ).toEqual([]);
  });

  it('proposes the label otherwise', () => {
    expect(
      diffAgainstWikidata(
        person,
        facts('Q1', { cyrillicNames: ['Лазар Хребељановић'] }),
      ),
    ).toEqual([
      {
        field: 'nameCyr',
        current: 'Кнез Лазар',
        proposed: 'Лазар Хребељановић',
      },
    ]);
  });

  it('suggests nothing for eras and dynasties (no WIKIDATA_SUGGESTABLE_FIELDS)', () => {
    expect(
      diffAgainstWikidata(
        { entityType: 'eras' },
        facts('Q1', { coordinates: { lon: 1, lat: 1 } }),
      ),
    ).toEqual([]);
  });
});
