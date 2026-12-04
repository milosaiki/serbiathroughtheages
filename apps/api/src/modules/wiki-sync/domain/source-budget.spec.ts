import {
  budgetSourceTexts,
  PROFILE_TEXT_BUDGET,
  truncateAtWhitespace,
} from './source-budget.js';

describe('truncateAtWhitespace', () => {
  it('keeps text that fits', () => {
    expect(truncateAtWhitespace('one two', 7)).toBe('one two');
  });

  it('cuts at the last whitespace that fits', () => {
    expect(truncateAtWhitespace('one two three', 10)).toBe('one two');
    // The whitespace right after the limit still counts as a boundary.
    expect(truncateAtWhitespace('one two three', 7)).toBe('one two');
  });

  it('hard-cuts a single long word', () => {
    expect(truncateAtWhitespace('abcdefghij', 4)).toBe('abcd');
    expect(truncateAtWhitespace('abc', 0)).toBe('');
  });
});

describe('budgetSourceTexts', () => {
  const words = (n: number): string =>
    Array.from({ length: n }, (_, i) => `w${i % 10}`).join(' ');

  it('splits the budget evenly and lets unused shares flow to later sources', () => {
    const short = { url: 'a', text: words(10) }; // 29 chars
    const long1 = { url: 'b', text: words(100) }; // 299 chars
    const long2 = { url: 'c', text: words(100) };
    const out = budgetSourceTexts([short, long1, long2], 300);

    expect(out.map((s) => s.url)).toEqual(['a', 'b', 'c']);
    expect(out[0].text).toBe(short.text);
    // (300 - 29) / 2 = 135 → cut at a word boundary.
    expect(out[1].text.length).toBeLessThanOrEqual(135);
    expect(out[1].text.length).toBeGreaterThan(100);
    expect(out[2].text.length).toBeLessThanOrEqual(
      300 - 29 - out[1].text.length,
    );
    expect(out[2].text.length).toBeGreaterThan(out[1].text.length - 3);
    for (const [i, source] of out.entries()) {
      const original = [short, long1, long2][i].text;
      expect(original.startsWith(source.text)).toBe(true);
      expect([undefined, ' ']).toContain(original[source.text.length]);
    }
  });

  it('drops sources without text and defaults to 40 000 characters', () => {
    const out = budgetSourceTexts([
      { url: 'a', text: '   ' },
      { url: 'b', text: words(20_000) },
    ]);
    expect(out.map((s) => s.url)).toEqual(['b']);
    expect(out[0].text.length).toBeLessThanOrEqual(PROFILE_TEXT_BUDGET);
    expect(out[0].text.length).toBeGreaterThan(PROFILE_TEXT_BUDGET - 3);
  });
});
