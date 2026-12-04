// Suggestions as the pipeline produces them, before they get an id and a run.
import type { Suggestion } from '@srb/contracts';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** A suggestion to insert. Duplicates (same fingerprint, whatever their status) are skipped on insert. */
export type NewSuggestion = DistributiveOmit<
  Suggestion,
  'id' | 'runId' | 'status' | 'createdAt' | 'decidedAt' | 'decidedBy'
> & { readonly fingerprint: string };

/** Keyset position in the review queue (created_at desc, id desc). */
export type SuggestionCursor = {
  readonly createdAt: string;
  readonly id: string;
};

export type SuggestionFilter = {
  readonly status: Suggestion['status'];
  readonly kind?: Suggestion['kind'];
  readonly entityType?: Suggestion['entityType'];
  readonly entityId?: string;
  readonly runId?: string;
};

/** Keeps the first suggestion per fingerprint. */
export function dedupeByFingerprint(
  items: readonly NewSuggestion[],
): NewSuggestion[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.fingerprint)) {
      return false;
    }
    seen.add(item.fingerprint);
    return true;
  });
}
