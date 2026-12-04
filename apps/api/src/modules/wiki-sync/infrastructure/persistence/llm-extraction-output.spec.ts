import type { ProfileExtraction } from '../../domain/extraction.js';
import {
  profileFromOutput,
  profileOutput,
  sectionFromOutput,
} from './llm-extraction-output.js';

const PROFILE: ProfileExtraction = {
  fields: [
    {
      field: 'title',
      value: 'King of Serbia',
      sourceUrl: 'https://a.example/',
      quote: 'king',
    },
    {
      field: 'reignRanges',
      value: [[1282, 1321]],
      sourceUrl: 'https://a.example/',
      quote: 'from 1282',
    },
  ],
  items: [
    {
      field: 'relations',
      relation: { label: 'Wife', values: ['Simonida'] },
      sourceUrl: 'https://a.example/',
      quote: 'married Simonida',
    },
  ],
  events: [],
};

/** What Postgres hands back: the stored JSON, round-tripped. */
const stored = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('llm_extractions output kinds', () => {
  it('reads a stored profile back only through the profile reader', () => {
    const row = stored(profileOutput(PROFILE));
    expect(profileFromOutput(row)).toEqual(PROFILE);
    expect(sectionFromOutput(row)).toBeNull();
  });

  it('keeps section rows without a discriminator valid, and never reads them as profiles', () => {
    const section = stored({ events: [], entities: [] });
    expect(sectionFromOutput(section)).toEqual({ events: [], entities: [] });
    expect(
      sectionFromOutput(stored({ type: 'section', events: [], entities: [] })),
    ).not.toBeNull();
    expect(profileFromOutput(section)).toBeNull();
  });

  it('rejects malformed profile rows', () => {
    expect(
      profileFromOutput({ type: 'profile', profile: { fields: [] } }),
    ).toBeNull();
    expect(
      profileFromOutput(
        stored(
          profileOutput({
            ...PROFILE,
            fields: [{ ...PROFILE.fields[0], field: 'nameCyr' }],
          } as unknown as ProfileExtraction),
        ),
      ),
    ).toBeNull();
    expect(
      sectionFromOutput({ type: 'other', events: [], entities: [] }),
    ).toBeNull();
  });
});
