// Smaller domain rules: fingerprints, eras, media, article sections, extraction checks, run stats, slugs.
import { capSectionText, isSkippedHeading, splitExtract } from './article.js';
import { eraForYear, parseEventYear } from './era-assignment.js';
import {
  checkEvent,
  containsVerbatim,
  restrictTitlesToLinks,
} from './extraction.js';
import {
  createFingerprint,
  eventFingerprint,
  fieldFingerprint,
  itemFingerprint,
  linkFingerprint,
} from './fingerprint.js';
import {
  canonicalUploadUrl,
  isCommonsPageUrl,
  isFreeLicense,
  isUploadWikimediaUrl,
  normalizeFileName,
  stripHtml,
} from './media-rules.js';
import { slugify } from './slug.js';
import { MAX_WARNINGS, RunStatsRecorder, safeRunError } from './sync-run.js';

describe('fingerprints', () => {
  it('are stable across runs and insensitive to formatting', () => {
    expect(linkFingerprint('people', 'lazar', 'Lazar of Serbia')).toBe(
      linkFingerprint('people', 'lazar', 'Lazar_of_Serbia'),
    );
    expect(
      fieldFingerprint(
        'cities',
        'nis',
        'coordinates',
        { lon: 1, lat: 2 },
        { lon: 3, lat: 4 },
      ),
    ).toBe(
      fieldFingerprint(
        'cities',
        'nis',
        'coordinates',
        { lat: 2, lon: 1 },
        { lat: 4, lon: 3 },
      ),
    );
    expect(eventFingerprint('empire', '1346', 'Dušan was  crowned')).toBe(
      eventFingerprint('empire', '1346', 'dušan was crowned'),
    );
    expect(createFingerprint('battles', 'Battle of Rovine')).toBe(
      createFingerprint('battles', 'battle of rovine'),
    );
  });

  it('differ when the proposal or the entity differs', () => {
    expect(linkFingerprint('people', 'lazar', 'A')).not.toBe(
      linkFingerprint('people', 'lazar', 'B'),
    );
    expect(linkFingerprint('people', 'lazar', 'A')).not.toBe(
      linkFingerprint('people', 'marko', 'A'),
    );
    expect(fieldFingerprint('battles', 'x', 'year', 1389, 1390)).not.toBe(
      fieldFingerprint('battles', 'x', 'year', 1388, 1390),
    );
  });
});

describe('item fingerprints', () => {
  const fact = (item: string) => itemFingerprint('nemanja', { field: 'facts', item });
  const relation = (label: string, values: string[]) =>
    itemFingerprint('nemanja', { field: 'relations', item: { label, values } });

  it('ignore case, spacing and relation value order', () => {
    expect(fact('Became a monk')).toBe(fact('  became   A MONK '));
    expect(relation('Sons', ['sava', 'Vukan'])).toBe(
      relation(' sons ', ['vukan', 'Sava']),
    );
  });

  it('differ by item, field, label and person', () => {
    expect(fact('Became a monk')).not.toBe(fact('Founded Studenica'));
    expect(relation('Sons', ['sava'])).not.toBe(relation('Daughters', ['sava']));
    expect(relation('Sons', ['sava'])).not.toBe(relation('Sons', ['sava', 'Vukan']));
    expect(fact('sons')).not.toBe(relation('sons', ['sons']));
    expect(fact('Became a monk')).not.toBe(
      itemFingerprint('sava', { field: 'facts', item: 'Became a monk' }),
    );
  });

  it('field fingerprints include the proposed value, so reworded text is a new proposal', () => {
    expect(
      fieldFingerprint('people', 'nemanja', 'bio', 'Old.', 'Founder of the dynasty.'),
    ).not.toBe(
      fieldFingerprint('people', 'nemanja', 'bio', 'Old.', 'He founded the dynasty.'),
    );
  });
});

describe('event to era by year', () => {
  const eras = [
    { id: 'raska', startYear: 1166, endYear: 1217 },
    { id: 'kingdom', startYear: 1217, endYear: 1282 },
  ];

  it('picks the containing era; the later era wins a shared boundary year', () => {
    expect(eraForYear(eras, 1190)).toBe('raska');
    expect(eraForYear(eras, 1217)).toBe('kingdom');
    expect(eraForYear(eras, 1300)).toBeNull();
  });

  it('parses the first year of a label', () => {
    expect(parseEventYear('c. 1190')).toBe(1190);
    expect(parseEventYear('1371–1389')).toBe(1371);
    expect(parseEventYear('the 1300s')).toBe(1300);
    expect(parseEventYear('spring')).toBeNull();
  });
});

describe('media rules', () => {
  it('accepts free licenses and rejects non-free or unknown ones', () => {
    for (const name of [
      'CC BY-SA 4.0',
      'CC BY 2.0',
      'Public domain',
      'PD-old-100',
      'CC0',
      'GFDL',
    ]) {
      expect(isFreeLicense({ licenseShortName: name, nonFree: false })).toBe(
        true,
      );
    }
    expect(
      isFreeLicense({ licenseShortName: 'Fair use', nonFree: false }),
    ).toBe(false);
    expect(
      isFreeLicense({ licenseShortName: 'CC BY-NC 2.0', nonFree: false }),
    ).toBe(false);
    expect(
      isFreeLicense({ licenseShortName: 'CC BY-SA 4.0', nonFree: true }),
    ).toBe(false);
    expect(isFreeLicense({ licenseShortName: null, nonFree: false })).toBe(
      false,
    );
    expect(
      isFreeLicense({
        licenseShortName: 'Some custom license',
        nonFree: false,
      }),
    ).toBe(false);
  });

  it('only allows https upload.wikimedia.org image URLs', () => {
    expect(
      isUploadWikimediaUrl(
        'https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg',
      ),
    ).toBe(true);
    expect(isUploadWikimediaUrl('http://upload.wikimedia.org/x.jpg')).toBe(
      false,
    );
    expect(
      isUploadWikimediaUrl('https://upload.wikimedia.org.evil.example/x.jpg'),
    ).toBe(false);
    expect(
      isUploadWikimediaUrl('https://user@upload.wikimedia.org/x.jpg'),
    ).toBe(false);
    expect(isUploadWikimediaUrl('javascript:alert(1)')).toBe(false);
    expect(
      isCommonsPageUrl('https://commons.wikimedia.org/wiki/File:X.jpg'),
    ).toBe(true);
  });

  it('maps thumb.wikimedia.org thumbnails onto upload.wikimedia.org and drops tracking parameters', () => {
    expect(
      canonicalUploadUrl(
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/X%2C_1870.jpg/960px-X%2C_1870.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo',
      ),
    ).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/X%2C_1870.jpg/960px-X%2C_1870.jpg',
    );
    expect(
      canonicalUploadUrl(
        'https://upload.wikimedia.org/wikipedia/commons/1/1e/X.jpg?utm_content=original',
      ),
    ).toBe('https://upload.wikimedia.org/wikipedia/commons/1/1e/X.jpg');
    expect(
      canonicalUploadUrl('https://thumb.wikimedia.org/other/x.jpg'),
    ).toBeNull();
    expect(
      canonicalUploadUrl('https://evil.example/wikipedia/x.jpg'),
    ).toBeNull();
    expect(canonicalUploadUrl('not a url')).toBeNull();
  });

  it('drops the hidden duplicate Commons puts in artist metadata (real extmetadata shape)', () => {
    expect(stripHtml('Unknown author<span style="display: none;">Unknown author</span>')).toBe('Unknown author');
    expect(
      stripHtml(
        '<bdi><a href="https://en.wikipedia.org/wiki/en:Adam_Stefanovi%C4%87" class="extiw" title="w:en:Adam Stefanović"><span title="Serbian lithographer and painter">Adam Stefanović</span></a></bdi>',
      ),
    ).toBe('Adam Stefanović');
    expect(stripHtml('<span hidden>secret</span>Visible')).toBe('Visible');
    expect(stripHtml('Unknown author Unknown author')).toBe('Unknown author');
    expect(stripHtml('Jan Jan Kowalski')).toBe('Jan Jan Kowalski');
  });

  it('strips HTML to plain text and normalises file names', () => {
    expect(
      stripHtml(
        '<a href="x">Jane&nbsp;Doe</a> &amp; <b>co</b><script>alert(1)</script>',
      ),
    ).toBe('Jane Doe & co');
    expect(stripHtml('&#x41;&#66;')).toBe('AB');
    expect(normalizeFileName('File:stefan_nemanja.jpg')).toBe(
      'Stefan nemanja.jpg',
    );
  });
});

describe('article sections', () => {
  const extract =
    'Lead text.\n\n== History ==\nOld.\n=== Sub ===\nDetail.\n\n== See also ==\nX\n\n== References ==\nY';

  it('splits on level-2 headings, keeping sub-headings inside', () => {
    expect(splitExtract(extract)).toEqual([
      { heading: '(lead)', text: 'Lead text.' },
      { heading: 'History', text: 'Old.\nSub\nDetail.' },
      { heading: 'See also', text: 'X' },
      { heading: 'References', text: 'Y' },
    ]);
  });

  it('skips the non-history headings', () => {
    expect(
      [
        'See also',
        'References',
        'Bibliography',
        'Further reading',
        'External links',
      ].every(isSkippedHeading),
    ).toBe(true);
    expect(isSkippedHeading('Middle Ages')).toBe(false);
  });

  it('caps oversized sections at a paragraph boundary', () => {
    const paragraph = `${'word '.repeat(200).trim()}.`;
    const capped = capSectionText(
      Array.from({ length: 30 }, () => paragraph).join('\n\n'),
      12_000,
    );
    expect(capped.length).toBeLessThanOrEqual(12_000);
    expect(capped.endsWith('.')).toBe(true);
  });
});

describe('extraction checks', () => {
  const text = 'In 1389 the armies met at Kosovo Field. Both commanders died.';

  it('requires a year present in the text and a verbatim quote of at most 25 words', () => {
    expect(
      checkEvent(
        {
          year: '1389',
          text: 'x',
          quote: 'In 1389 the armies met at Kosovo Field',
        },
        1389,
        text,
      ),
    ).toEqual({ ok: true });
    expect(
      checkEvent(
        { year: '1390', text: 'x', quote: 'In 1389 the armies met' },
        1390,
        text,
      ),
    ).toEqual({ ok: false, reason: 'year-not-in-text' });
    expect(
      checkEvent(
        {
          year: '1389',
          text: 'x',
          quote: 'In 1389 the armies fought at Kosovo',
        },
        1389,
        text,
      ),
    ).toEqual({ ok: false, reason: 'quote-not-verbatim' });
    expect(
      checkEvent(
        { year: '1389', text: 'x', quote: `In 1389 ${'a '.repeat(30)}` },
        1389,
        text,
      ),
    ).toEqual({ ok: false, reason: 'quote-too-long' });
    expect(
      checkEvent({ year: 'spring', text: 'x', quote: 'x' }, null, text),
    ).toEqual({ ok: false, reason: 'no-year' });
    expect(
      containsVerbatim('He said “yes” – twice', 'said "yes" - twice'),
    ).toBe(true);
  });

  it('keeps only titles that are among the section links', () => {
    const restricted = restrictTitlesToLinks(
      {
        events: [],
        entities: [
          { kind: 'person', name: 'Lazar', wikipediaTitle: 'lazar_of_serbia' },
          {
            kind: 'place',
            name: 'Evil',
            wikipediaTitle: 'https://evil.example/',
          },
        ],
      },
      ['Lazar of Serbia'],
    );
    expect(restricted.entities.map((e) => e.wikipediaTitle)).toEqual([
      'Lazar of Serbia',
      null,
    ]);
  });
});

describe('run stats', () => {
  it('any warning makes the run partial; warnings are capped at 50', () => {
    const recorder = new RunStatsRecorder();
    expect(recorder.status()).toBe('succeeded');
    for (let i = 0; i < 70; i += 1) {
      recorder.warn(`warning ${i}`);
    }
    expect(recorder.status()).toBe('partial');
    expect(recorder.snapshot().warnings).toHaveLength(MAX_WARNINGS);
    expect(recorder.snapshot().warnings.at(-1)).toBe('…and 21 more warning(s)');
  });

  it('never stores key-like secrets in run errors', () => {
    expect(
      safeRunError(new Error('401 for key sk-ant-api03-abcdefghijkl')),
    ).toBe('401 for key [redacted]');
  });
});

describe('slugs', () => {
  it('builds valid slugs', () => {
    expect(slugify('Battle of the Morava 1190')).toBe('battle-of-morava-1190');
    expect(slugify('Đurađ Branković')).toBe('durad-brankovic');
    expect(slugify('New')).toBe('draft');
    expect(slugify('x'.repeat(80)).length).toBeLessThanOrEqual(64);
  });
});
