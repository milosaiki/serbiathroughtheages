// Per-record sync: one record's Claude profile → review suggestions. Pure (no I/O); the caller
// saves the suggestions and logs what was skipped.
import {
  type Era,
  type ItemProposal,
  type Person,
  TEXT_SUGGESTABLE_FIELDS,
} from '@srb/contracts';
import {
  currentFieldValue,
  type FieldTarget,
  hasItem,
  sameValue,
} from '../../domain/content-fields.js';
import { parseEventYear } from '../../domain/era-assignment.js';
import {
  MAX_EVIDENCE_CHARS,
  type ProfileEvent,
  type ProfileExtraction,
  type ProfileFieldProposal,
  type ProfileItemProposal,
} from '../../domain/extraction.js';
import { fieldFingerprint, itemFingerprint } from '../../domain/fingerprint.js';
import type { NewSuggestion } from '../../domain/suggestion.js';
import { normalizeTitle } from '../../domain/title-normalization.js';
import { eraEventSuggestion } from './era-event-suggestion.js';

export type ProfileMapping = {
  readonly suggestions: NewSuggestion[];
  /** One line per proposal that did not become a suggestion, for the run log. */
  readonly skipped: string[];
};

/**
 * What the prompt is told the record holds now: its TEXT_SUGGESTABLE_FIELDS, plus facts and
 * relations for people and events for eras (so it proposes only what is new).
 */
export function profileCurrent(target: FieldTarget): Record<string, unknown> {
  const fields: readonly string[] = TEXT_SUGGESTABLE_FIELDS[target.entityType];
  const current: Record<string, unknown> = Object.fromEntries(
    fields.map((field) => [field, currentFieldValue(target, field)]),
  );
  if (target.entityType === 'people') {
    current.facts = target.entity.facts;
    current.relations = target.entity.relations;
  }
  if (target.entityType === 'eras') {
    current.events = target.entity.events;
  }
  return current;
}

function evidence(quote: string): string {
  return quote.trim().slice(0, MAX_EVIDENCE_CHARS);
}

/**
 * Person id per normalised name and Cyrillic name. A key two people share is ambiguous (null), so
 * it is never mapped.
 */
function personIds(people: readonly Person[]): Map<string, string | null> {
  const ids = new Map<string, string | null>();
  for (const person of people) {
    const keys = new Set(
      [person.name, person.nameCyr]
        .map((name) => normalizeTitle(name))
        .filter((key) => key.length > 0),
    );
    for (const key of keys) {
      ids.set(
        key,
        ids.has(key) && ids.get(key) !== person.id ? null : person.id,
      );
    }
  }
  return ids;
}

function fieldSuggestion(
  target: FieldTarget,
  proposal: ProfileFieldProposal,
): NewSuggestion | null {
  const current = currentFieldValue(target, proposal.field);
  const proposed =
    proposal.field === 'reignRanges'
      ? proposal.value.map(([from, to]) => [from, to])
      : proposal.value.trim();
  if (sameValue(current, proposed)) {
    return null;
  }
  const { entityType } = target;
  const entityId = target.entity.id;
  return {
    kind: 'field',
    origin: 'llm',
    entityType,
    entityId,
    proposal: { field: proposal.field, current, proposed },
    sourceUrl: proposal.sourceUrl,
    evidence: evidence(proposal.quote),
    fingerprint: fieldFingerprint(
      entityType,
      entityId,
      proposal.field,
      current,
      proposed,
    ),
  };
}

function itemProposal(
  item: ProfileItemProposal,
  ids: Map<string, string | null>,
): ItemProposal {
  if (item.field === 'facts') {
    return { field: 'facts', item: item.fact.trim() };
  }
  const values = item.relation.values.map(
    (value) => ids.get(normalizeTitle(value)) ?? value.trim(),
  );
  return {
    field: 'relations',
    item: { label: item.relation.label.trim(), values: [...new Set(values)] },
  };
}

function itemSuggestion(
  person: Person,
  item: ProfileItemProposal,
  ids: Map<string, string | null>,
): NewSuggestion | null {
  const proposal = itemProposal(item, ids);
  if (hasItem(person, proposal)) {
    return null;
  }
  return {
    kind: 'item',
    origin: 'llm',
    entityType: 'people',
    entityId: person.id,
    proposal,
    sourceUrl: item.sourceUrl,
    evidence: evidence(item.quote),
    fingerprint: itemFingerprint(person.id, proposal),
  };
}

function eventSuggestion(
  era: Era,
  event: ProfileEvent,
  skipped: string[],
): NewSuggestion | null {
  const year = parseEventYear(event.year);
  if (year === null || year < era.startYear || year > era.endYear) {
    skipped.push(
      `event "${event.year}" outside era ${era.id} (${era.startYear}–${era.endYear})`,
    );
    return null;
  }
  const suggestion = eraEventSuggestion(era, event, event.sourceUrl);
  if (!suggestion) {
    skipped.push(`event "${event.year}" already in era ${era.id}`);
  }
  return suggestion;
}

/**
 * - fields → `field` suggestions (origin llm), unless equal to the current value
 * - facts / relations (people) → `item` suggestions, unless already present; relation values that
 *   name an existing person (name or Cyrillic name, normalised) become that person's id
 * - events (eras) → `event` suggestions for this era, unless already listed or dated outside it
 * Each cites the proposal's source URL and quote.
 */
export function mapProfile(
  target: FieldTarget,
  profile: ProfileExtraction,
  people: readonly Person[],
): ProfileMapping {
  const skipped: string[] = [];
  const allowed: readonly string[] = TEXT_SUGGESTABLE_FIELDS[target.entityType];
  const suggestions: NewSuggestion[] = [];

  for (const proposal of profile.fields) {
    if (!allowed.includes(proposal.field)) {
      skipped.push(
        `field ${proposal.field} is not a text field of ${target.entityType}`,
      );
      continue;
    }
    const suggestion = fieldSuggestion(target, proposal);
    if (!suggestion) {
      skipped.push(`field ${proposal.field} unchanged`);
      continue;
    }
    suggestions.push(suggestion);
  }

  if (target.entityType === 'people') {
    const ids = personIds(people);
    for (const item of profile.items) {
      const suggestion = itemSuggestion(target.entity, item, ids);
      if (!suggestion) {
        skipped.push(`${item.field} item already present`);
        continue;
      }
      suggestions.push(suggestion);
    }
  }

  if (target.entityType === 'eras') {
    for (const event of profile.events) {
      const suggestion = eventSuggestion(target.entity, event, skipped);
      if (suggestion) {
        suggestions.push(suggestion);
      }
    }
  }
  return { suggestions, skipped };
}
