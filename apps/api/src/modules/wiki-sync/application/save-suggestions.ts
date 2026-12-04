// The one path every run (full or per record) stores its suggestions through.
import {
  dedupeByFingerprint,
  type NewSuggestion,
} from '../domain/suggestion.js';
import { refKey, type EntityRef } from '../domain/sync-entity.js';
import type {
  SuggestionRepository,
  SupersedeSlot,
} from './ports/repositories.port.js';

type FieldSlot = { readonly ref: EntityRef; readonly field: string };

/**
 * The (entity, field) slots that Claude-drafted field suggestions in the batch replace, each with
 * the batch's fingerprints for that slot. Wikidata field suggestions never supersede: their
 * fingerprint already tracks the curated value, so a re-run proposes the same one.
 */
function llmFieldSlots(
  items: readonly NewSuggestion[],
): Map<string, FieldSlot & { fingerprints: string[] }> {
  const slots = new Map<string, FieldSlot & { fingerprints: string[] }>();
  for (const item of items) {
    if (item.kind !== 'field' || item.origin !== 'llm') {
      continue;
    }
    const ref: EntityRef = {
      entityType: item.entityType,
      entityId: item.entityId,
    };
    const key = `${refKey(ref)}:${item.proposal.field}`;
    const slot = slots.get(key) ?? {
      ref,
      field: item.proposal.field,
      fingerprints: [],
    };
    slot.fingerprints.push(item.fingerprint);
    slots.set(key, slot);
  }
  return slots;
}

/**
 * Dedupes the batch, then in one transaction: revives re-proposed rows a newer proposal had
 * superseded, supersedes the older pending proposals its Claude-drafted field suggestions replace
 * (a new bio for X supersedes X's pending bio, not its title nor anyone else's bio), and inserts.
 * A re-proposed suggestion keeps (or gets back) its pending row, since its fingerprint is in the
 * batch; one superseded because it went stale on accept is never revived (see
 * SuggestionRepository.saveBatch). Returns how many suggestions were created.
 */
export function saveSuggestions(
  repository: SuggestionRepository,
  runId: string,
  suggestions: readonly NewSuggestion[],
): Promise<number> {
  if (suggestions.length === 0) {
    return Promise.resolve(0);
  }
  const batch = dedupeByFingerprint(suggestions);
  const slots: SupersedeSlot[] = [...llmFieldSlots(batch).values()].map(
    ({ ref, field, fingerprints }) => ({
      ref,
      field,
      keepFingerprints: fingerprints,
    }),
  );
  return repository.saveBatch(runId, batch, slots);
}
