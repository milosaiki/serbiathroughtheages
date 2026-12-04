import {
  SUGGESTABLE_FIELDS,
  TEXT_SUGGESTABLE_FIELDS,
  type Person,
} from '@srb/contracts';
import { sampleAtlas } from '../../../../test/support/fixtures.js';
import {
  currentFieldValue,
  type FieldTarget,
  hasItem,
  sameValue,
  withFieldValue,
  withItem,
} from './content-fields.js';

function targets(): FieldTarget[] {
  const atlas = sampleAtlas();
  return [
    { entityType: 'people', entity: atlas.people[0] },
    { entityType: 'battles', entity: atlas.battles[0] },
    { entityType: 'places', entity: atlas.places[0] },
    { entityType: 'cities', entity: atlas.cities[0] },
    { entityType: 'eras', entity: atlas.eras[0] },
    { entityType: 'dynasties', entity: atlas.dynasties[0] },
  ];
}

function person(overrides: Partial<Person> = {}): Person {
  return { ...sampleAtlas().people[0], ...overrides };
}

describe('currentFieldValue / withFieldValue', () => {
  it('cover every SUGGESTABLE_FIELDS field of every resource', () => {
    for (const target of targets()) {
      for (const field of SUGGESTABLE_FIELDS[target.entityType]) {
        expect(
          currentFieldValue(target, field),
          `${target.entityType}.${field}`,
        ).not.toBeUndefined();
      }
    }
  });

  it('read and replace each text field, trimming the value', () => {
    for (const target of targets()) {
      const record: Readonly<Record<string, unknown>> = target.entity;
      for (const field of TEXT_SUGGESTABLE_FIELDS[target.entityType]) {
        if (field === 'reignRanges') {
          continue;
        }
        expect(currentFieldValue(target, field)).toBe(record[field]);
        const next = withFieldValue(target, field, '  New text.  ');
        expect(next?.entityType).toBe(target.entityType);
        expect(next?.entity).toEqual({
          ...target.entity,
          [field]: 'New text.',
        });
      }
    }
  });

  it('reject empty, blank, oversized and non-string text', () => {
    const [people, battles] = targets();
    expect(withFieldValue(people, 'bio', '')).toBeNull();
    expect(withFieldValue(people, 'bio', '   ')).toBeNull();
    expect(withFieldValue(people, 'bio', 'x'.repeat(20001))).toBeNull();
    expect(withFieldValue(people, 'title', 42)).toBeNull();
    expect(withFieldValue(battles, 'summary', null)).toBeNull();
    expect(withFieldValue(people, 'bio', 'x'.repeat(20000))).not.toBeNull();
  });

  it('ignore fields that are not suggestable for the resource', () => {
    const [people, battles, , cities, eras, dynasties] = targets();
    expect(currentFieldValue(people, 'facts')).toBeUndefined();
    expect(currentFieldValue(people, 'summary')).toBeUndefined();
    expect(currentFieldValue(cities, 'name')).toBeUndefined();
    expect(currentFieldValue(eras, 'name')).toBeUndefined();
    expect(withFieldValue(battles, 'bio', 'x')).toBeNull();
    expect(withFieldValue(dynasties, 'generations', 'x')).toBeNull();
    expect(withFieldValue(eras, 'events', 'x')).toBeNull();
  });

  it('era summary and dynasty note / span', () => {
    const [, , , , eras, dynasties] = targets();
    expect(currentFieldValue(eras, 'summary')).toBe(
      'Nemanja unites the Serbian lands.',
    );
    expect(
      withFieldValue(eras, 'summary', 'Raška rises.')?.entity,
    ).toMatchObject({
      summary: 'Raška rises.',
      name: 'Grand Principality of Raška',
    });
    expect(currentFieldValue(dynasties, 'note')).toBe('Main line');
    expect(
      withFieldValue(dynasties, 'span', '1166–1371 (main line)')?.entity,
    ).toMatchObject({ span: '1166–1371 (main line)', note: 'Main line' });
  });

  it('reignRanges: [from, to] integer pairs within the year bounds, to >= from', () => {
    const [people] = targets();
    expect(currentFieldValue(people, 'reignRanges')).toEqual([[1166, 1196]]);
    expect(
      withFieldValue(people, 'reignRanges', [
        [1166, 1196],
        [1198, 1199],
      ])?.entity,
    ).toMatchObject({
      reignRanges: [
        [1166, 1196],
        [1198, 1199],
      ],
    });
    expect(
      withFieldValue(people, 'reignRanges', [[1300, 1300]]),
    ).not.toBeNull();
    for (const bad of [
      [[1300, 1200]],
      [[1300.5, 1310]],
      [[1300, '1310']],
      [[1300]],
      [[1300, 1310, 1320]],
      [[-3001, 1300]],
      [[1300, 3001]],
      [],
      '1166–1196',
      [1166, 1196],
    ]) {
      expect(
        withFieldValue(people, 'reignRanges', bad),
        JSON.stringify(bad),
      ).toBeNull();
    }
  });

  it('keep the Wikidata fields as they were', () => {
    const [people, battles, places] = targets();
    expect(currentFieldValue(people, 'nameCyr')).toBe('Стефан Немања');
    expect(withFieldValue(people, 'life', '1113–1199')?.entity).toMatchObject({
      life: '1113–1199',
    });
    expect(currentFieldValue(battles, 'year')).toBe(1168);
    expect(withFieldValue(battles, 'year', 1169)?.entity).toMatchObject({
      year: 1169,
    });
    expect(withFieldValue(battles, 'year', '1169')).toBeNull();
    expect(currentFieldValue(places, 'coordinates')).toEqual({
      lon: 20.53,
      lat: 43.49,
    });
    expect(
      withFieldValue(places, 'coordinates', { lon: 20.6, lat: 43.5 })?.entity,
    ).toMatchObject({ lon: 20.6, lat: 43.5 });
    expect(withFieldValue(places, 'coordinates', { lon: 20.6 })).toBeNull();
  });
});

describe('sameValue', () => {
  it('compares arrays (reignRanges) element by element', () => {
    expect(sameValue([[1166, 1196]], [[1166, 1196]])).toBe(true);
    expect(sameValue([[1166, 1196]], [[1166, 1197]])).toBe(false);
    expect(
      sameValue(
        [[1166, 1196]],
        [
          [1166, 1196],
          [1200, 1201],
        ],
      ),
    ).toBe(false);
    expect(sameValue([], [])).toBe(true);
    expect(sameValue([1, 2], { 0: 1, 1: 2 })).toBe(false);
    expect(sameValue({ lon: 1, lat: 2 }, { lat: 2, lon: 1 })).toBe(true);
    expect(sameValue('a', 'a')).toBe(true);
    expect(sameValue(null, undefined)).toBe(false);
  });
});

describe('hasItem / withItem', () => {
  it('facts: dedupe ignores case and whitespace', () => {
    const p = person({ facts: ['Became a monk'] });
    expect(hasItem(p, { field: 'facts', item: '  became   A MONK ' })).toBe(
      true,
    );
    expect(hasItem(p, { field: 'facts', item: 'Founded Studenica' })).toBe(
      false,
    );
  });

  it('facts: appends to the end (trimmed)', () => {
    const p = person({ facts: ['Became a monk'] });
    expect(
      withItem(p, { field: 'facts', item: ' Founded Studenica ' }).facts,
    ).toEqual(['Became a monk', 'Founded Studenica']);
  });

  it('relations: present when a same-label relation holds every proposed value', () => {
    const p = person({
      relations: [{ label: 'Sons', values: ['sava', 'Vukan'] }],
    });
    expect(
      hasItem(p, {
        field: 'relations',
        item: { label: 'sons', values: ['vukan'] },
      }),
    ).toBe(true);
    expect(
      hasItem(p, {
        field: 'relations',
        item: { label: 'Sons', values: ['sava', 'Stefan'] },
      }),
    ).toBe(false);
    expect(
      hasItem(p, {
        field: 'relations',
        item: { label: 'Daughters', values: ['sava'] },
      }),
    ).toBe(false);
  });

  it('relations: merges into the same-label relation, keeping order and skipping values it has', () => {
    const p = person({
      relations: [
        { label: 'Spouse', values: ['Anna'] },
        { label: 'Sons', values: ['sava', 'Vukan'] },
      ],
    });
    expect(
      withItem(p, {
        field: 'relations',
        item: { label: 'SONS', values: ['vukan', 'Stefan', 'Stefan'] },
      }).relations,
    ).toEqual([
      { label: 'Spouse', values: ['Anna'] },
      { label: 'Sons', values: ['sava', 'Vukan', 'Stefan'] },
    ]);
  });

  it('relations: appends a new relation when no label matches', () => {
    const p = person({ relations: [{ label: 'Sons', values: ['sava'] }] });
    expect(
      withItem(p, {
        field: 'relations',
        item: { label: ' Daughters ', values: ['Jefimija'] },
      }).relations,
    ).toEqual([
      { label: 'Sons', values: ['sava'] },
      { label: 'Daughters', values: ['Jefimija'] },
    ]);
  });
});
