// The shared source / scope / field contracts the sync api enforces (packages/contracts/src/sync.ts).
import {
  entitySourceCreateSchema,
  SUGGESTABLE_FIELDS,
  sourceKindOf,
  sourceUrlSchema,
  syncRunListQuerySchema,
  syncSourceCreateSchema,
  syncSourceUpdateSchema,
  TEXT_SUGGESTABLE_FIELDS,
  WIKIDATA_SUGGESTABLE_FIELDS,
} from '@srb/contracts';

describe('sourceKindOf', () => {
  it.each([
    'https://en.wikipedia.org/wiki/History_of_Serbia',
    'https://en.m.wikipedia.org/wiki/Stefan_Du%C5%A1an',
    'https://en.wikipedia.org/wiki/Serbian_Empire#Administration',
    '  https://EN.wikipedia.org/wiki/Kosovo  ',
  ])('reads %s through MediaWiki', (url) => {
    expect(sourceKindOf(url)).toBe('wikipedia');
  });

  it.each([
    'https://sr.wikipedia.org/wiki/Србија',
    'https://en.wikipedia.org/w/index.php?title=Serbia',
    'https://en.wikipedia.org.evil.example/wiki/Serbia',
    'https://www.britannica.com/place/Serbia',
  ])('reads %s as a web page', (url) => {
    expect(sourceKindOf(url)).toBe('web');
  });
});

describe('sourceUrlSchema', () => {
  it('trims and accepts a full https URL', () => {
    expect(
      sourceUrlSchema.parse('  https://www.britannica.com/place/Serbia '),
    ).toBe('https://www.britannica.com/place/Serbia');
  });

  it.each([
    'http://example.com/page',
    'https://user:pw@example.com/page',
    'https://user@example.com/page',
    'ftp://example.com/file',
    'javascript:alert(1)',
    '//example.com/page',
    'example.com/page',
    '',
  ])('rejects %s', (url) => {
    const result = sourceUrlSchema.safeParse(url);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Use a full https:// URL');
  });

  it.each([
    ['HTTPS://Example.COM:443/a#x', 'https://example.com/a'],
    ['https://example.com./a', 'https://example.com/a'],
    [
      'https://Example.com.../a/./b/../c?q=1#frag',
      'https://example.com/a/c?q=1',
    ],
    ['https://example.com', 'https://example.com/'],
    ['https://example.com:8443/a', 'https://example.com:8443/a'],
    [
      'https://en.wikipedia.org/wiki/Serbian_Empire#Administration',
      'https://en.wikipedia.org/wiki/Serbian_Empire',
    ],
  ])('normalises %s to %s', (input, expected) => {
    expect(sourceUrlSchema.parse(input)).toBe(expected);
  });

  it('gives the same URL for two spellings of one page, through the create schemas', () => {
    const a = entitySourceCreateSchema.parse({
      url: 'https://EXAMPLE.com/p#one',
    });
    const b = syncSourceCreateSchema.parse({
      url: 'https://example.com:443/p',
    });
    expect(a.url).toBe(b.url);
  });

  it('rejects a host made only of dots', () => {
    expect(sourceUrlSchema.safeParse('https://./a').success).toBe(false);
  });

  it('rechecks the length after normalising', () => {
    // 2040 characters as typed; each space becomes %20, so the normalised URL is longer than 2048.
    const url = `https://example.com/${' '.repeat(10)}${'a'.repeat(2048 - 20 - 10 - 8)}`;
    expect(url.length).toBeLessThanOrEqual(2048);
    expect(sourceUrlSchema.safeParse(url).success).toBe(false);
  });

  it('rejects URLs longer than 2048 characters', () => {
    const url = `https://example.com/${'a'.repeat(2048)}`;
    expect(sourceUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe('source bodies', () => {
  it('create: url plus an optional trimmed label; unknown keys are rejected', () => {
    expect(
      syncSourceCreateSchema.parse({
        url: 'https://a.example/x',
        label: ' A ',
      }),
    ).toEqual({ url: 'https://a.example/x', label: 'A' });
    expect(
      entitySourceCreateSchema.safeParse({
        url: 'https://a.example/x',
        id: '1',
      }).success,
    ).toBe(false);
    expect(
      syncSourceCreateSchema.safeParse({
        url: 'https://a.example/x',
        label: '  ',
      }).success,
    ).toBe(false);
  });

  it('update: label may be cleared with null; sort is a 0..32767 integer', () => {
    expect(
      syncSourceUpdateSchema.parse({ label: null, enabled: false }),
    ).toEqual({
      label: null,
      enabled: false,
    });
    expect(syncSourceUpdateSchema.safeParse({ sort: -1 }).success).toBe(false);
    expect(syncSourceUpdateSchema.safeParse({ sort: 1.5 }).success).toBe(false);
    expect(syncSourceUpdateSchema.safeParse({ sort: 32768 }).success).toBe(
      false,
    );
    expect(
      syncSourceUpdateSchema.safeParse({ url: 'https://a.example' }).success,
    ).toBe(false);
  });
});

describe('syncRunListQuerySchema', () => {
  it('takes both scope keys or neither', () => {
    expect(syncRunListQuerySchema.parse({})).toEqual({});
    expect(
      syncRunListQuerySchema.parse({
        entityType: 'people',
        entityId: 'stefan-dusan',
      }),
    ).toEqual({ entityType: 'people', entityId: 'stefan-dusan' });
    expect(
      syncRunListQuerySchema.safeParse({ entityType: 'people' }).success,
    ).toBe(false);
    expect(
      syncRunListQuerySchema.safeParse({ entityId: 'stefan-dusan' }).success,
    ).toBe(false);
    expect(
      syncRunListQuerySchema.safeParse({ entityType: 'reigns', entityId: 'x' })
        .success,
    ).toBe(false);
  });
});

describe('SUGGESTABLE_FIELDS', () => {
  it('is the per-type union of Wikidata and text replace fields', () => {
    for (const type of Object.keys(
      SUGGESTABLE_FIELDS,
    ) as (keyof typeof SUGGESTABLE_FIELDS)[]) {
      expect([...SUGGESTABLE_FIELDS[type]]).toEqual([
        ...WIKIDATA_SUGGESTABLE_FIELDS[type],
        ...TEXT_SUGGESTABLE_FIELDS[type],
      ]);
    }
    expect(SUGGESTABLE_FIELDS.people).toEqual([
      'nameCyr',
      'life',
      'bio',
      'title',
      'reignLabel',
      'reignRanges',
    ]);
  });
});
