// Title normalisation for matching curated names against Wikipedia titles.

const FOLDED: Readonly<Record<string, string>> = { đ: 'd', ł: 'l', ø: 'o', æ: 'ae', ß: 'ss', ı: 'i' };

/** Words that say what a thing is rather than which thing it is; ignored when comparing tokens. */
const GENERIC_WORDS = new Set([
  'of', 'and', 'in', 'at', 'on', 'de', 'von', 'the',
  'prince', 'princess', 'king', 'queen', 'emperor', 'empress', 'tsar', 'despot', 'saint', 'st',
  'crown', 'grand', 'vojvoda', 'knez', 'house', 'battle', 'siege', 'monastery', 'fortress',
]);

/**
 * Case-, diacritic-, punctuation- and article-insensitive form of a title or name.
 * "Battle of the Maritsa" and "battle_of_Maritsa" both give "battle of maritsa".
 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/_/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[đłøæßı]/g, (c) => FOLDED[c] ?? c)
    .replace(/['’`"“”«»]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Siege of Belgrade (1456)" → { base: "Siege of Belgrade", qualifier: "1456" }. */
export function splitDisambiguator(title: string): { base: string; qualifier: string | null } {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(title);
  if (!match || match[1].trim() === '') {
    return { base: title.trim(), qualifier: null };
  }
  return { base: match[1].trim(), qualifier: match[2].trim() };
}

/** Normalised title without its trailing "(…)" disambiguator. */
export function matchKey(title: string): string {
  return normalizeTitle(splitDisambiguator(title).base);
}

/** 3–4 digit years mentioned in a string, e.g. a disambiguator "(1456)". */
export function yearsIn(text: string): number[] {
  return [...text.matchAll(/(?<!\d)(\d{3,4})(?!\d)/g)].map((m) => Number(m[1]));
}

/** Distinctive tokens: normalised words minus generic ones like "battle", "prince", "of". */
export function coreTokens(title: string): Set<string> {
  return new Set(matchKey(title).split(' ').filter((t) => t.length > 0 && !GENERIC_WORDS.has(t)));
}

/**
 * Similarity in [0, 1] between a curated name and a link title: Jaccard over core tokens. It is 0
 * unless one token set contains the other and they share at least two tokens (or are identical), so
 * "Studenica" ~ "Studenica Monastery" and "Stefan Lazarević" ~ "Despot Stefan Lazarević", but
 * "Stefan Uroš I" !~ "Stefan Uroš III" and "Crown Prince Aleksandar" !~ "Aleksandar Vučić".
 * (A redirect from the name itself, e.g. "Prince Lazar" → "Lazar of Serbia", is a candidate anyway.)
 */
export function titleSimilarity(name: string, title: string): number {
  if (matchKey(name) === matchKey(title)) {
    return 1;
  }
  const a = coreTokens(name);
  const b = coreTokens(title);
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  const shared = [...a].filter((t) => b.has(t)).length;
  const union = new Set([...a, ...b]).size;
  const contained = shared === Math.min(a.size, b.size);
  if (!contained || (shared < 2 && shared !== union)) {
    return 0;
  }
  return shared / union;
}
