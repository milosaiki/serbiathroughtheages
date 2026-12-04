import {
  coreTokens,
  matchKey,
  normalizeTitle,
  splitDisambiguator,
  titleSimilarity,
  yearsIn,
} from './title-normalization.js';

describe('title normalisation', () => {
  it('ignores case, diacritics, underscores, punctuation and "the"', () => {
    expect(normalizeTitle('Battle_of_the_Maritsa')).toBe('battle of maritsa');
    expect(normalizeTitle('Stefan Dušan')).toBe(normalizeTitle('stefan dusan'));
    expect(normalizeTitle('Đurađ Branković')).toBe('durad brankovic');
    expect(normalizeTitle('Mehmed-paša Sokolović')).toBe(
      'mehmed pasa sokolovic',
    );
    expect(normalizeTitle("Saint Sava's  Church")).toBe('saint savas church');
  });

  it('splits a trailing disambiguator', () => {
    expect(splitDisambiguator('Siege of Belgrade (1456)')).toEqual({
      base: 'Siege of Belgrade',
      qualifier: '1456',
    });
    expect(splitDisambiguator('Ras')).toEqual({ base: 'Ras', qualifier: null });
    expect(splitDisambiguator('(1456)')).toEqual({
      base: '(1456)',
      qualifier: null,
    });
    expect(matchKey('Ras (fortress)')).toBe('ras');
  });

  it('finds years', () => {
    expect(yearsIn('1456')).toEqual([1456]);
    expect(yearsIn('fortress')).toEqual([]);
    expect(yearsIn('12345')).toEqual([]);
  });

  it('drops generic words from core tokens', () => {
    expect([...coreTokens('Prince Lazar')]).toEqual(['lazar']);
    expect([...coreTokens('Battle of Kosovo')]).toEqual(['kosovo']);
  });

  it('scores containment similarity, not loose overlap', () => {
    expect(titleSimilarity('Studenica', 'Studenica (monastery)')).toBe(1);
    expect(titleSimilarity('Studenica', 'Studenica Monastery')).toBe(1);
    expect(titleSimilarity('Despot Stefan Lazarević', 'Stefan Lazarević')).toBe(
      1,
    );
    expect(
      titleSimilarity('Republic of Serbia', 'Socialist Republic of Serbia'),
    ).toBeCloseTo(2 / 3);
    expect(titleSimilarity('Prince Lazar', 'Lazar of Serbia')).toBe(0);
    expect(titleSimilarity('Crown Prince Aleksandar', 'Aleksandar Vučić')).toBe(
      0,
    );
    expect(titleSimilarity('Stefan Uroš I', 'Stefan Uroš III')).toBe(0);
    expect(titleSimilarity('Battle of Pantino', 'Battle of the Morava')).toBe(
      0,
    );
  });
});
