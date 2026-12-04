// Suggestion fingerprints: the same proposal hashes the same on every run, so the unique index
// dedupes it, and a rejected suggestion is never re-created.
import { createHash } from 'node:crypto';
import type { ItemProposal, SyncEntityType } from '@srb/contracts';
import { normalizeItemText } from './content-fields.js';
import { normalizeTitle } from './title-normalization.js';

/** JSON with sorted object keys, so {lon, lat} and {lat, lon} hash the same. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function hash(parts: readonly unknown[]): string {
  return createHash('sha256')
    .update(canonicalJson(parts), 'utf8')
    .digest('hex');
}

export function linkFingerprint(
  entityType: SyncEntityType,
  entityId: string,
  title: string,
): string {
  return hash(['link', entityType, entityId, normalizeTitle(title)]);
}

/** Includes `current`: once the curated value changes, a fresh comparison may be proposed again. */
export function fieldFingerprint(
  entityType: SyncEntityType,
  entityId: string,
  field: string,
  current: unknown,
  proposed: unknown,
): string {
  return hash([
    'field',
    entityType,
    entityId,
    field,
    current ?? null,
    proposed,
  ]);
}

/**
 * Keyed on the normalised item, so the same fact or relation (whatever its case, spacing or value
 * order) is proposed once and a rejected one never returns.
 */
export function itemFingerprint(
  entityId: string,
  proposal: ItemProposal,
): string {
  const item =
    proposal.field === 'facts'
      ? normalizeItemText(proposal.item)
      : [
          normalizeItemText(proposal.item.label),
          [...new Set(proposal.item.values.map(normalizeItemText))].sort(),
        ];
  return hash(['item', 'people', entityId, proposal.field, item]);
}

/** Keyed on the verbatim evidence rather than Claude's paraphrase, which can vary between runs. */
export function eventFingerprint(
  eraId: string,
  year: string,
  quote: string,
): string {
  return hash(['event', eraId, year.trim(), normalizeItemText(quote)]);
}

export function createFingerprint(
  resource: 'people' | 'battles' | 'places',
  titleOrName: string,
): string {
  return hash(['create', resource, normalizeTitle(titleOrName)]);
}
