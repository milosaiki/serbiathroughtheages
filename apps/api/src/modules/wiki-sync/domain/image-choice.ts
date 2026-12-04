// Which of an item's several P94 / P41 values to attach. Pure, framework-free.
import type { YearSpan } from './matching.js';
import type { ImageCandidate } from './wiki-page.js';

/** No qualifier at all: nothing is known about the period, so it neither fits nor clashes. */
const UNDATED = 0;
/** Dated, but entirely outside the record's span: loses to an undated value. */
const DISJOINT = -1;

/** Years (inclusive) the candidate's qualifier range shares with the span; UNDATED or DISJOINT otherwise. */
function fit(candidate: ImageCandidate, span: YearSpan): number {
  if (candidate.startYear === null && candidate.endYear === null) {
    return UNDATED;
  }
  const from = Math.max(candidate.startYear ?? span.from, span.from);
  const to = Math.min(candidate.endYear ?? span.to, span.to);
  return to >= from ? to - from + 1 : DISJOINT;
}

/**
 * One image out of a statement's values:
 * 1. only preferred-rank values compete when any is preferred;
 * 2. with a year span (an era's start–end, a ruler's reign), the value whose P580/P582 range overlaps
 *    the span most wins; an undated value beats one dated entirely outside the span;
 * 3. otherwise, and on ties, the first in statement order.
 * Null when there are no candidates.
 */
export function chooseImage(
  candidates: readonly ImageCandidate[],
  span: YearSpan | null,
): ImageCandidate | null {
  const preferred = candidates.filter((c) => c.preferred);
  const pool = preferred.length > 0 ? preferred : candidates;
  if (pool.length === 0) {
    return null;
  }
  if (span === null) {
    return pool[0];
  }
  let best = pool[0];
  let bestFit = fit(best, span);
  for (const candidate of pool.slice(1)) {
    const candidateFit = fit(candidate, span);
    if (candidateFit > bestFit) {
      best = candidate;
      bestFit = candidateFit;
    }
  }
  return best;
}
