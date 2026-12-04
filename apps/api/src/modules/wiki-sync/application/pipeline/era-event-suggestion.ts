// The "event" suggestion for one era, shared by the full run (era picked by year) and the per-record
// run (the era being synced).
import type { Era } from '@srb/contracts';
import { hasEvent } from '../../domain/content-fields.js';
import { MAX_EVIDENCE_CHARS } from '../../domain/extraction.js';
import { eventFingerprint } from '../../domain/fingerprint.js';
import type { NewSuggestion } from '../../domain/suggestion.js';

export type EventDraft = {
  readonly year: string;
  readonly text: string;
  /** Verbatim evidence; the fingerprint is keyed on it rather than on the paraphrased text. */
  readonly quote: string;
};

/** Null when the era already lists the event (same year and text). */
export function eraEventSuggestion(
  era: Era,
  event: EventDraft,
  sourceUrl: string,
): NewSuggestion | null {
  const proposed = { year: event.year.trim(), text: event.text.trim() };
  if (hasEvent(era, proposed)) {
    return null;
  }
  return {
    kind: 'event',
    origin: 'llm',
    entityType: 'eras',
    entityId: era.id,
    proposal: { eraId: era.id, event: proposed },
    sourceUrl,
    evidence: event.quote.trim().slice(0, MAX_EVIDENCE_CHARS),
    fingerprint: eventFingerprint(era.id, proposed.year, event.quote),
  };
}
