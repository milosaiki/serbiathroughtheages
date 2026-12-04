// How much of each source's text a per-record sync sends to the model.

/** Characters of source text per per-record sync, across all its sources (spec §3). */
export const PROFILE_TEXT_BUDGET = 40_000;

/** At most `max` characters, cut at the last whitespace that fits (hard cut when there is none). */
export function truncateAtWhitespace(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  if (max <= 0) {
    return '';
  }
  // A whitespace at index `max` still ends the kept part on a word boundary.
  const window = text.slice(0, max + 1);
  const match = /\s(?=\S*$)/.exec(window);
  const cut = match && match.index > 0 ? match.index : max;
  return text.slice(0, cut).trimEnd();
}

/**
 * Splits `total` characters evenly over the sources that have text, in order; what a source does not
 * use flows to the ones after it. Sources with no text are dropped.
 */
export function budgetSourceTexts<T extends { readonly text: string }>(
  sources: readonly T[],
  total: number = PROFILE_TEXT_BUDGET,
): T[] {
  const withText = sources
    .map((source) => ({ source, text: source.text.trim() }))
    .filter((s) => s.text.length > 0);
  let remaining = total;
  return withText.flatMap(({ source, text }, index) => {
    const share = Math.floor(remaining / (withText.length - index));
    const kept = truncateAtWhitespace(text, share);
    remaining -= kept.length;
    return kept.length > 0 ? [{ ...source, text: kept }] : [];
  });
}
