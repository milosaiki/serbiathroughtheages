import { sampleAtlas } from '../../../../test/support/fixtures.js';
import {
  type AtlasMediaRow,
  smallImageUrl,
  toAtlasImages,
} from './atlas-images.js';

const UPLOAD = 'https://upload.wikimedia.org/wikipedia/commons';

describe('smallImageUrl', () => {
  it('swaps a wider standard thumbnail to 250px, keeping the encoding as stored', () => {
    expect(
      smallImageUrl(
        `${UPLOAD}/thumb/a/ab/Stefan_Nemanja_%28fresco%29.jpg/960px-Stefan_Nemanja_%28fresco%29.jpg`,
        1200,
      ),
    ).toBe(
      `${UPLOAD}/thumb/a/ab/Stefan_Nemanja_%28fresco%29.jpg/250px-Stefan_Nemanja_%28fresco%29.jpg`,
    );
    expect(
      smallImageUrl(
        `${UPLOAD}/thumb/1/1d/Emblem_of_Yugoslavia_%281963%E2%80%931992%29.svg/960px-Emblem_of_Yugoslavia_%281963%E2%80%931992%29.svg.png`,
        512,
      ),
    ).toBe(
      `${UPLOAD}/thumb/1/1d/Emblem_of_Yugoslavia_%281963%E2%80%931992%29.svg/250px-Emblem_of_Yugoslavia_%281963%E2%80%931992%29.svg.png`,
    );
  });

  it('keeps a thumbnail that is already 250px or smaller', () => {
    const url = `${UPLOAD}/thumb/a/ab/Seal.png/120px-Seal.png`;
    expect(smallImageUrl(url, 120)).toBe(url);
    const exact = `${UPLOAD}/thumb/a/ab/Seal.png/250px-Seal.png`;
    expect(smallImageUrl(exact, 600)).toBe(exact);
  });

  it('builds the 250px thumbnail of an original wider than 250px', () => {
    expect(smallImageUrl(`${UPLOAD}/5/5f/Ras_fortress.jpg`, 800)).toBe(
      `${UPLOAD}/thumb/5/5f/Ras_fortress.jpg/250px-Ras_fortress.jpg`,
    );
    // SVG thumbnails are PNGs.
    expect(
      smallImageUrl(`${UPLOAD}/f/f3/Coat_of_arms_of_Serbia.svg`, 1000),
    ).toBe(
      `${UPLOAD}/thumb/f/f3/Coat_of_arms_of_Serbia.svg/250px-Coat_of_arms_of_Serbia.svg.png`,
    );
    expect(
      smallImageUrl(`${UPLOAD}/0/0a/Grb_Srbije_%C4%8Cirilica.png`, 400),
    ).toBe(
      `${UPLOAD}/thumb/0/0a/Grb_Srbije_%C4%8Cirilica.png/250px-Grb_Srbije_%C4%8Cirilica.png`,
    );
  });

  it('returns the url when there is no safe 250px variant', () => {
    const small = `${UPLOAD}/5/5f/Seal.png`;
    expect(smallImageUrl(small, 250)).toBe(small);
    const tiff = `${UPLOAD}/5/5f/Charter.tif`;
    expect(smallImageUrl(tiff, 4000)).toBe(tiff);
    const badHash = `${UPLOAD}/5/6f/Seal.png`;
    expect(smallImageUrl(badHash, 800)).toBe(badHash);
    const longName = `${UPLOAD}/5/5f/${'A'.repeat(151)}.jpg`;
    expect(smallImageUrl(longName, 800)).toBe(longName);
    const unknownPath = 'https://upload.wikimedia.org/somewhere/else.jpg';
    expect(smallImageUrl(unknownPath, 800)).toBe(unknownPath);
  });

  it('never leaves upload.wikimedia.org', () => {
    const elsewhere = 'https://example.org/thumb/a/ab/X.jpg/960px-X.jpg';
    expect(smallImageUrl(elsewhere, 1200)).toBe(elsewhere);
    const http = 'http://upload.wikimedia.org/wikipedia/commons/5/5f/X.jpg';
    expect(smallImageUrl(http, 800)).toBe(http);
  });
});

function row(partial: Partial<AtlasMediaRow> = {}): AtlasMediaRow {
  return {
    entityType: 'people',
    entityId: 'nemanja',
    role: 'image',
    file: 'Stefan Nemanja.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Stefan_Nemanja.jpg',
    thumbUrl: `${UPLOAD}/thumb/a/ab/Stefan_Nemanja.jpg/960px-Stefan_Nemanja.jpg`,
    width: 1200,
    height: 800,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    artist: 'Example',
    hidden: false,
    fetchedAt: '2026-11-15T10:00:00.000Z',
    ...partial,
  };
}

describe('toAtlasImages', () => {
  const { images: _images, ...records } = sampleAtlas();

  it('maps a row to the public shape', () => {
    expect(toAtlasImages([row()], records)).toEqual([
      {
        entityType: 'people',
        entityId: 'nemanja',
        role: 'image',
        url: `${UPLOAD}/thumb/a/ab/Stefan_Nemanja.jpg/960px-Stefan_Nemanja.jpg`,
        smallUrl: `${UPLOAD}/thumb/a/ab/Stefan_Nemanja.jpg/250px-Stefan_Nemanja.jpg`,
        width: 1200,
        height: 800,
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Stefan_Nemanja.jpg',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
        artist: 'Example',
      },
    ]);
  });

  it('keeps one image per entity and role: most recently fetched, then file name', () => {
    const images = toAtlasImages(
      [
        row({ file: 'B.jpg' }),
        row({
          file: 'Later.jpg',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:Later.jpg',
          fetchedAt: '2026-11-15T12:00:00.000Z',
        }),
        row({ file: 'A.jpg' }),
        row({ role: 'coat-of-arms', file: 'Arms.svg' }),
      ],
      records,
    );
    expect(images.map((i) => [i.role, i.sourceUrl])).toEqual([
      ['coat-of-arms', expect.any(String)],
      ['image', 'https://commons.wikimedia.org/wiki/File:Later.jpg'],
    ]);
    const winner = toAtlasImages(
      [
        row({
          file: 'B.jpg',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:B.jpg',
        }),
        row({
          file: 'A.jpg',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        }),
      ],
      records,
    );
    expect(winner.map((i) => i.sourceUrl)).toEqual([
      'https://commons.wikimedia.org/wiki/File:A.jpg',
    ]);
  });

  it('skips hidden rows (the next visible one takes the slot) and records no longer in the atlas', () => {
    const images = toAtlasImages(
      [
        row({ file: 'A.jpg', hidden: true }),
        row({
          file: 'B.jpg',
          fetchedAt: '2026-11-16T10:00:00.000Z',
          sourceUrl: 'https://commons.wikimedia.org/wiki/File:B.jpg',
        }),
        row({ entityId: 'deleted-person' }),
      ],
      records,
    );
    expect(images.map((i) => `${i.entityId}: ${i.sourceUrl}`)).toEqual([
      'nemanja: https://commons.wikimedia.org/wiki/File:B.jpg',
    ]);
  });

  it('orders by entityType, entityId, role', () => {
    const images = toAtlasImages(
      [
        row({ entityType: 'people', entityId: 'sava' }),
        row({ entityType: 'eras', entityId: 'raska', role: 'flag' }),
        row({ entityType: 'people', entityId: 'nemanja', role: 'image' }),
        row({ entityType: 'eras', entityId: 'raska', role: 'coat-of-arms' }),
        row({ entityType: 'dynasties', entityId: 'nemanjic' }),
      ],
      records,
    );
    expect(
      images.map((i) => `${i.entityType}/${i.entityId}/${i.role}`),
    ).toEqual([
      'dynasties/nemanjic/image',
      'eras/raska/coat-of-arms',
      'eras/raska/flag',
      'people/nemanja/image',
      'people/sava/image',
    ]);
  });
});
