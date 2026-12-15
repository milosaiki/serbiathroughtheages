import type { Atlas } from '@srb/contracts';
import { sampleAtlas } from '../../../../test/support/fixtures.js';
import { AtlasSnapshot } from './atlas-snapshot.js';

function translatedAtlas(): Atlas {
  const atlas = sampleAtlas();
  atlas.eras[0] = {
    ...atlas.eras[0],
    translations: {
      sr: {
        short: 'Рашка',
        neighbors: ['Византија'],
        events: [{ year: '1166', text: 'Немања преузима власт' }],
      },
    },
  };
  atlas.people[0] = {
    ...atlas.people[0],
    translations: { sr: { title: 'Велики жупан' } },
  };
  return atlas;
}

function parse(json: string): Atlas {
  return JSON.parse(json) as Atlas;
}

describe('AtlasSnapshot editions', () => {
  const snapshot = AtlasSnapshot.of(translatedAtlas());

  it('serves the authored English text without translations', () => {
    const atlas = parse(snapshot.edition('en').json);
    expect(atlas.eras[0].short).toBe('Raška');
    expect(atlas.eras[0]).not.toHaveProperty('translations');
    expect(atlas.people[0]).not.toHaveProperty('translations');
  });

  it('overlays Serbian Cyrillic, falling back to English per field', () => {
    const atlas = parse(snapshot.edition('sr-Cyrl').json);
    expect(atlas.eras[0].short).toBe('Рашка');
    expect(atlas.eras[0].name).toBe('Grand Principality of Raška');
    expect(atlas.eras[0].neighbors[0]).toEqual({
      label: 'Византија',
      lon: 22,
      lat: 41,
    });
    expect(atlas.eras[0].events[0].text).toBe('Немања преузима власт');
    expect(atlas.people[0].name).toBe('Стефан Немања');
    expect(atlas.people[0].title).toBe('Велики жупан');
    expect(atlas.people[0].relations[0].values).toEqual(['sava']);
  });

  it('transliterates the Serbian edition to Latin', () => {
    const atlas = parse(snapshot.edition('sr-Latn').json);
    expect(atlas.eras[0].short).toBe('Raška');
    expect(atlas.people[0].name).toBe('Stefan Nemanja');
    expect(atlas.people[0].title).toBe('Veliki župan');
    expect(atlas.eras[0].events[0].text).toBe('Nemanja preuzima vlast');
  });

  it('keeps events added after the Serbian list was written, in English', () => {
    const atlas = sampleAtlas();
    atlas.eras[0] = {
      ...atlas.eras[0],
      events: [
        { year: '1166', text: 'Nemanja takes power' },
        { year: '1166', text: 'Nemanja moves to Ras' },
        { year: '1190s', text: 'Studenica is built' },
        { year: '1196', text: 'Nemanja abdicates' },
      ],
      translations: {
        sr: {
          events: [
            { year: '1166', text: 'Немања преузима власт' },
            { year: '1190-их', text: 'Подигнута Студеница' },
            { year: '1202', text: 'Догађај којег више нема на енглеском' },
          ],
        },
      },
    };

    const events = parse(AtlasSnapshot.of(atlas).edition('sr-Cyrl').json)
      .eras[0].events;

    expect(events).toEqual([
      { year: '1166', text: 'Немања преузима власт' },
      { year: '1166', text: 'Nemanja moves to Ras' },
      { year: '1190-их', text: 'Подигнута Студеница' },
      { year: '1196', text: 'Nemanja abdicates' },
    ]);
  });

  it('gives each locale its own version and memoizes it', () => {
    const versions = new Set(
      (['en', 'sr-Cyrl', 'sr-Latn'] as const).map(
        (locale) => snapshot.edition(locale).version,
      ),
    );
    expect(versions.size).toBe(3);
    expect(snapshot.edition('en')).toBe(snapshot.edition('en'));
  });
});
