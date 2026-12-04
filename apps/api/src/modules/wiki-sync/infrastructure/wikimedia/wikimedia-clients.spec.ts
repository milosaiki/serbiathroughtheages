import type { PoliteHttpClient } from '../http/polite-http.client.js';
import { CommonsApiClient } from './commons.client.js';
import { MediaWikiWikipediaClient } from './mediawiki-wikipedia.client.js';
import { toFacts, WikidataApiClient } from './wikidata.client.js';

/** A PoliteHttpClient stand-in that records parameters and replays canned bodies. */
function fakeHttp(bodies: unknown[]) {
  const params: Record<string, string>[] = [];
  const http = {
    actionApi: (_endpoint: string, p: Record<string, string>) => {
      params.push(p);
      return Promise.resolve(bodies.shift());
    },
    getJsonOrNull: () => Promise.resolve(bodies.shift() ?? null),
  } as unknown as PoliteHttpClient;
  return { http, params };
}

type Rank = 'normal' | 'preferred' | 'deprecated';
type Extra = {
  rank?: Rank;
  qualifiers?: Record<
    string,
    { snaktype: string; datavalue?: { value: unknown } }[]
  >;
};
const value = (v: unknown, extra: Extra = {}) => ({
  mainsnak: { snaktype: 'value', datavalue: { value: v } },
  rank: 'normal' as Rank,
  ...extra,
});

describe('Wikidata facts', () => {
  it('reads P31, P625, dates, P18 and Cyrillic names', () => {
    const facts = toFacts('Q1', {
      labels: {
        sr: { value: 'Лазар Хребељановић' },
        en: { value: 'Lazar of Serbia' },
      },
      aliases: { sr: [{ value: 'Кнез Лазар' }, { value: 'Knez Lazar' }] },
      claims: {
        P31: [value({ id: 'Q5' })],
        P569: [value({ time: '+1329-00-00T00:00:00Z', precision: 9 })],
        P570: [value({ time: '+1389-06-15T00:00:00Z', precision: 11 })],
        P18: [value('Lazar_of_Serbia.jpg')],
        P625: [
          value({
            latitude: 43.5,
            longitude: 21.3,
            globe: 'http://www.wikidata.org/entity/Q2',
          }),
        ],
      },
    });
    expect(facts).toEqual({
      id: 'Q1',
      instanceOf: ['Q5'],
      coordinates: { lon: 21.3, lat: 43.5 },
      pointInTime: null,
      startYear: null,
      endYear: null,
      birthYear: 1329,
      deathYear: 1389,
      image: 'Lazar of Serbia.jpg',
      coatsOfArms: [],
      flags: [],
      cyrillicNames: ['Лазар Хребељановић', 'Кнез Лазар'],
    });
  });

  it('reads every live P94 / P41 value with its P580 / P582 period and rank', () => {
    const time = (t: string, precision = 9) => ({
      snaktype: 'value',
      datavalue: { value: { time: t, precision } },
    });
    const facts = toFacts('Q36704', {
      claims: {
        P94: [
          value('Emblem_of_Yugoslavia_(1943–1963).svg', {
            qualifiers: {
              P580: [time('+1943-11-29T00:00:00Z', 11)],
              P582: [time('+1963-04-07T00:00:00Z', 11)],
            },
          }),
          value('Emblem of Yugoslavia (1963–1992).svg', {
            rank: 'preferred',
            qualifiers: { P580: [time('+1963-00-00T00:00:00Z')] },
          }),
          value('Coat of arms of the Kingdom of Yugoslavia.svg', {
            // Decade precision is not a year.
            qualifiers: { P582: [time('+1940-00-00T00:00:00Z', 8)] },
          }),
          value('Old emblem.svg', { rank: 'deprecated' }),
          { mainsnak: { snaktype: 'novalue' }, rank: 'normal' },
          value('Emblem of Yugoslavia (1963–1992).svg'),
        ],
        P41: [value('Flag_of_Yugoslavia_(1946-1992).svg')],
      },
    });
    expect(facts.coatsOfArms).toEqual([
      {
        file: 'Emblem of Yugoslavia (1943–1963).svg',
        startYear: 1943,
        endYear: 1963,
        preferred: false,
      },
      {
        file: 'Emblem of Yugoslavia (1963–1992).svg',
        startYear: 1963,
        endYear: null,
        preferred: true,
      },
      {
        file: 'Coat of arms of the Kingdom of Yugoslavia.svg',
        startYear: null,
        endYear: null,
        preferred: false,
      },
    ]);
    expect(facts.flags).toEqual([
      {
        file: 'Flag of Yugoslavia (1946-1992).svg',
        startYear: null,
        endYear: null,
        preferred: false,
      },
    ]);
    expect(facts.image).toBeNull();
  });

  it('prefers preferred rank, and drops circa, decade precision and disputed years', () => {
    const facts = toFacts('Q1', {
      claims: {
        P585: [
          value({ time: '+1388-00-00T00:00:00Z', precision: 9 }),
          value(
            { time: '+1389-00-00T00:00:00Z', precision: 9 },
            { rank: 'preferred' },
          ),
        ],
        P569: [
          value(
            { time: '+1320-00-00T00:00:00Z', precision: 9 },
            {
              qualifiers: {
                P1480: [
                  {
                    snaktype: 'value',
                    datavalue: { value: { id: 'Q5727902' } },
                  },
                ],
              },
            },
          ),
        ],
        P570: [value({ time: '+1380-00-00T00:00:00Z', precision: 8 })],
        P580: [
          value({ time: '+1410-00-00T00:00:00Z', precision: 9 }),
          value({ time: '+1411-00-00T00:00:00Z', precision: 9 }),
        ],
        P625: [
          value({
            latitude: 1,
            longitude: 2,
            globe: 'http://www.wikidata.org/entity/Q405',
          }),
        ],
      },
    });
    expect(facts).toMatchObject({
      pointInTime: 1389,
      birthYear: null,
      deathYear: null,
      startYear: null,
      coordinates: null,
    });
  });

  it('batches ids into one wbgetentities call and skips missing items', async () => {
    const { http, params } = fakeHttp([
      {
        entities: {
          Q1: { id: 'Q1', claims: {} },
          Q2: { id: 'Q2', missing: '' },
        },
      },
    ]);
    const result = await new WikidataApiClient(http).getFacts([
      'Q1',
      'Q2',
      'not-an-id',
    ]);
    expect(params[0]).toMatchObject({
      action: 'wbgetentities',
      ids: 'Q1|Q2',
      props: 'claims|labels|aliases',
    });
    expect([...result.keys()]).toEqual(['Q1']);
  });
});

describe('Wikipedia title resolution', () => {
  it('follows normalisation and redirects, flags disambiguation and section redirects', async () => {
    const { http, params } = fakeHttp([
      {
        query: {
          normalized: [{ from: 'prince_Lazar', to: 'Prince Lazar' }],
          redirects: [
            { from: 'Prince Lazar', to: 'Lazar of Serbia' },
            {
              from: 'Kosovo 1389',
              to: 'Battle of Kosovo',
              tofragment: 'Aftermath',
            },
          ],
          pages: [
            {
              title: 'Lazar of Serbia',
              pageprops: { wikibase_item: 'Q1' },
              pageimage: 'Lazar_of_Serbia.jpg',
            },
            { title: 'Battle of Kosovo', pageprops: { wikibase_item: 'Q2' } },
            {
              title: 'Ras',
              pageprops: { wikibase_item: 'Q3', disambiguation: '' },
            },
            { title: 'Nowhere', missing: true },
          ],
        },
      },
    ]);
    const pages = await new MediaWikiWikipediaClient(http).resolveTitles([
      'prince_Lazar',
      'Kosovo 1389',
      'Ras',
      'Nowhere',
      'Bad|title',
    ]);

    expect(params[0].titles).toBe('prince_Lazar|Kosovo 1389|Ras|Nowhere');
    expect(pages.get('prince_Lazar')).toMatchObject({
      title: 'Lazar of Serbia',
      exists: true,
      redirected: true,
      wikidataId: 'Q1',
      pageImage: 'Lazar of Serbia.jpg',
    });
    expect(pages.get('Kosovo 1389')).toMatchObject({
      title: 'Battle of Kosovo',
      fragment: 'Aftermath',
    });
    expect(pages.get('Ras')).toMatchObject({ disambiguation: true });
    expect(pages.get('Nowhere')).toMatchObject({
      exists: false,
      wikidataId: null,
    });
    expect(pages.has('Bad|title')).toBe(false);
  });

  it('throws on API-level errors', async () => {
    const { http } = fakeHttp([
      { errors: [{ code: 'toomanyvalues', text: 'Too many values' }] },
    ]);
    await expect(
      new MediaWikiWikipediaClient(http).resolveTitles(['A']),
    ).rejects.toThrow('API error toomanyvalues');
  });
});

describe('Commons imageinfo', () => {
  it('maps imageinfo and extmetadata', async () => {
    const { http, params } = fakeHttp([
      {
        query: {
          normalized: [
            {
              from: 'File:Lazar_of_Serbia.jpg',
              to: 'File:Lazar of Serbia.jpg',
            },
          ],
          pages: [
            {
              title: 'File:Lazar of Serbia.jpg',
              imageinfo: [
                {
                  url: 'https://upload.wikimedia.org/wikipedia/commons/1/1a/Lazar_of_Serbia.jpg',
                  descriptionurl:
                    'https://commons.wikimedia.org/wiki/File:Lazar_of_Serbia.jpg',
                  thumburl:
                    'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Lazar_of_Serbia.jpg/640px-Lazar_of_Serbia.jpg',
                  width: 1000,
                  height: 1400,
                  mime: 'image/jpeg',
                  extmetadata: {
                    LicenseShortName: { value: 'Public domain' },
                    Artist: { value: '<i>Unknown</i>' },
                    NonFree: { value: 'false' },
                  },
                },
              ],
            },
            { title: 'File:Missing.jpg', missing: true },
          ],
        },
      },
    ]);
    const images = await new CommonsApiClient(http).getImages([
      'Lazar of Serbia.jpg',
      'Missing.jpg',
    ]);
    expect(params[0]).toMatchObject({
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '960',
    });
    expect(images.get('Lazar of Serbia.jpg')).toMatchObject({
      licenseShortName: 'Public domain',
      nonFree: false,
      artistHtml: '<i>Unknown</i>',
      width: 1000,
    });
    expect(images.has('Missing.jpg')).toBe(false);
  });
});
