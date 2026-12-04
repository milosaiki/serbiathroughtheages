import type { Era, Person } from '@srb/contracts';
import { sampleAtlas } from '../../../../../test/support/fixtures.js';
import type { FieldTarget } from '../../domain/content-fields.js';
import {
  EMPTY_PROFILE,
  type ProfileExtraction,
} from '../../domain/extraction.js';
import {
  eventFingerprint,
  fieldFingerprint,
  itemFingerprint,
} from '../../domain/fingerprint.js';
import { mapProfile, profileCurrent } from './profile-mapper.js';

const URL = 'https://history.example/nemanja';
const atlas = sampleAtlas();
const people: readonly Person[] = atlas.people;
const nemanja = atlas.people[0];
const raska: Era = atlas.eras[0];
const person: FieldTarget = { entityType: 'people', entity: nemanja };
const era: FieldTarget = { entityType: 'eras', entity: raska };

function profile(partial: Partial<ProfileExtraction>): ProfileExtraction {
  return { ...EMPTY_PROFILE, ...partial };
}

describe('profileCurrent', () => {
  it('holds the type’s text fields plus its list fields', () => {
    expect(profileCurrent(person)).toEqual({
      bio: nemanja.bio,
      title: nemanja.title,
      reignLabel: nemanja.reignLabel,
      reignRanges: nemanja.reignRanges,
      facts: nemanja.facts,
      relations: nemanja.relations,
    });
    expect(profileCurrent(era)).toEqual({
      summary: raska.summary,
      events: raska.events,
    });
    expect(
      profileCurrent({ entityType: 'cities', entity: atlas.cities[0] }),
    ).toEqual({});
  });
});

describe('mapProfile', () => {
  it('turns a changed field into an llm field suggestion citing the source and quote', () => {
    const { suggestions, skipped } = mapProfile(
      person,
      profile({
        fields: [
          {
            field: 'bio',
            value: '  Grand Župan who united the Serbian lands.  ',
            sourceUrl: URL,
            quote: 'united the Serbian lands',
          },
          {
            field: 'reignRanges',
            value: [[1166, 1196]],
            sourceUrl: URL,
            quote: 'from 1166 to 1196',
          },
        ],
      }),
      people,
    );
    expect(suggestions).toEqual([
      {
        kind: 'field',
        origin: 'llm',
        entityType: 'people',
        entityId: 'nemanja',
        proposal: {
          field: 'bio',
          current: 'Founder of the dynasty.',
          proposed: 'Grand Župan who united the Serbian lands.',
        },
        sourceUrl: URL,
        evidence: 'united the Serbian lands',
        fingerprint: fieldFingerprint(
          'people',
          'nemanja',
          'bio',
          'Founder of the dynasty.',
          'Grand Župan who united the Serbian lands.',
        ),
      },
    ]);
    // reignRanges equals the current value.
    expect(skipped).toEqual(['field reignRanges unchanged']);
  });

  it('skips a field that is not a text field of the type', () => {
    const { suggestions, skipped } = mapProfile(
      era,
      profile({
        fields: [{ field: 'bio', value: 'x', sourceUrl: URL, quote: 'x' }],
      }),
      people,
    );
    expect(suggestions).toEqual([]);
    expect(skipped).toEqual(['field bio is not a text field of eras']);
  });

  it('maps facts and relations to item suggestions, relation names to person ids', () => {
    const { suggestions, skipped } = mapProfile(
      person,
      profile({
        items: [
          {
            field: 'facts',
            fact: 'Founded Studenica',
            sourceUrl: URL,
            quote: 'founded Studenica',
          },
          // Already a fact (case-insensitive).
          {
            field: 'facts',
            fact: 'became a monk',
            sourceUrl: URL,
            quote: 'became a monk',
          },
          {
            field: 'relations',
            relation: { label: 'Sons', values: ['Saint Sava', 'Vukan'] },
            sourceUrl: URL,
            quote: 'his sons Vukan and Sava',
          },
          // Cyrillic name → id; already present.
          {
            field: 'relations',
            relation: { label: 'sons', values: ['Свети Сава'] },
            sourceUrl: URL,
            quote: 'Свети Сава',
          },
        ],
      }),
      people,
    );
    expect(suggestions.map((s) => [s.kind, s.proposal, s.evidence])).toEqual([
      [
        'item',
        { field: 'facts', item: 'Founded Studenica' },
        'founded Studenica',
      ],
      [
        'item',
        {
          field: 'relations',
          item: { label: 'Sons', values: ['sava', 'Vukan'] },
        },
        'his sons Vukan and Sava',
      ],
    ]);
    expect(suggestions[1]).toMatchObject({
      entityType: 'people',
      entityId: 'nemanja',
      origin: 'llm',
      sourceUrl: URL,
      fingerprint: itemFingerprint('nemanja', {
        field: 'relations',
        item: { label: 'Sons', values: ['sava', 'Vukan'] },
      }),
    });
    expect(skipped).toEqual([
      'facts item already present',
      'relations item already present',
    ]);
  });

  it('leaves a name two people share unmapped', () => {
    const twins = [
      ...people,
      { ...atlas.people[1], id: 'sava-2', nameCyr: 'Сава' },
    ];
    const { suggestions } = mapProfile(
      person,
      profile({
        items: [
          {
            field: 'relations',
            relation: { label: 'Kin', values: ['Saint Sava'] },
            sourceUrl: URL,
            quote: 'Saint Sava',
          },
        ],
      }),
      twins,
    );
    expect(suggestions[0]?.proposal).toEqual({
      field: 'relations',
      item: { label: 'Kin', values: ['Saint Sava'] },
    });
  });

  it('turns era events into event suggestions for this era, skipping known and out-of-range ones', () => {
    const { suggestions, skipped } = mapProfile(
      era,
      profile({
        events: [
          {
            year: '1190',
            text: 'Battle of the Morava',
            sourceUrl: URL,
            quote: 'In 1190 the Byzantine army defeated Nemanja',
          },
          {
            year: '1166',
            text: 'Nemanja takes power',
            sourceUrl: URL,
            quote: 'took power in 1166',
          },
          {
            year: '1389',
            text: 'Battle of Kosovo',
            sourceUrl: URL,
            quote: 'Kosovo in 1389',
          },
        ],
      }),
      people,
    );
    expect(suggestions).toEqual([
      {
        kind: 'event',
        origin: 'llm',
        entityType: 'eras',
        entityId: 'raska',
        proposal: {
          eraId: 'raska',
          event: { year: '1190', text: 'Battle of the Morava' },
        },
        sourceUrl: URL,
        evidence: 'In 1190 the Byzantine army defeated Nemanja',
        fingerprint: eventFingerprint(
          'raska',
          '1190',
          'In 1190 the Byzantine army defeated Nemanja',
        ),
      },
    ]);
    expect(skipped).toEqual([
      'event "1166" already in era raska',
      'event "1389" outside era raska (1166–1217)',
    ]);
  });

  it('ignores items for non-people and events for non-eras', () => {
    const extra = profile({
      items: [{ field: 'facts', fact: 'x', sourceUrl: URL, quote: 'x' }],
      events: [{ year: '1190', text: 'x', sourceUrl: URL, quote: 'x' }],
    });
    expect(
      mapProfile(
        { entityType: 'battles', entity: atlas.battles[0] },
        extra,
        people,
      ).suggestions,
    ).toEqual([]);
  });
});
