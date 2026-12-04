// Reading and writing the suggestable fields on contract entities, for accepting suggestions.
import {
  type Battle,
  type City,
  type DynastyTree,
  type Era,
  type EraEvent,
  type ItemProposal,
  type Person,
  type Place,
  type Relation,
  SUGGESTABLE_FIELDS,
  type SyncEntityType,
} from '@srb/contracts';
import type { Coordinates } from './wiki-page.js';

/** The content entity a field suggestion targets, per resource (a dynasty is its full tree record). */
export type FieldTarget =
  | { entityType: 'people'; entity: Person }
  | { entityType: 'battles'; entity: Battle }
  | { entityType: 'places'; entity: Place }
  | { entityType: 'cities'; entity: City }
  | { entityType: 'eras'; entity: Era }
  | { entityType: 'dynasties'; entity: DynastyTree };

/**
 * How a suggestable field's value is shaped. Every field in SUGGESTABLE_FIELDS is free text unless
 * listed in NON_TEXT_FIELDS, so a field added to the contract lists is covered without a new branch.
 * - "text": a non-empty trimmed string of at most MAX_TEXT characters
 * - "year": a number (Wikidata year)
 * - "coordinates": the {lon, lat} pair stored as the entity's `lon` / `lat`
 * - "yearRanges": [from, to] integer pairs within the year bounds, to >= from
 */
type FieldKind = 'text' | 'year' | 'coordinates' | 'yearRanges';

const NON_TEXT_FIELDS: Readonly<
  Partial<Record<string, Exclude<FieldKind, 'text'>>>
> = {
  year: 'year',
  coordinates: 'coordinates',
  reignRanges: 'yearRanges',
};

/** Same bounds as the content schemas (`text`, `year` in packages/contracts/src/schemas.ts). */
const MAX_TEXT = 20000;
const MIN_YEAR = -3000;
const MAX_YEAR = 3000;

function fieldKind(
  entityType: SyncEntityType,
  field: string,
): FieldKind | undefined {
  const allowed: readonly string[] = SUGGESTABLE_FIELDS[entityType];
  if (!allowed.includes(field)) {
    return undefined;
  }
  return NON_TEXT_FIELDS[field] ?? 'text';
}

function coordinatesOf(
  entity: Readonly<Record<string, unknown>>,
): Coordinates | null {
  const { lon, lat } = entity;
  return typeof lon === 'number' && typeof lat === 'number'
    ? { lon, lat }
    : null;
}

/** The value a field suggestion's `current` is compared with. Undefined for fields that are not suggestable. */
export function currentFieldValue(target: FieldTarget, field: string): unknown {
  const kind = fieldKind(target.entityType, field);
  if (kind === undefined) {
    return undefined;
  }
  const entity: Readonly<Record<string, unknown>> = target.entity;
  return kind === 'coordinates' ? coordinatesOf(entity) : entity[field];
}

function asCoordinates(value: unknown): Coordinates | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  return coordinatesOf(value as Record<string, unknown>);
}

function asText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  return text.length > 0 && text.length <= MAX_TEXT ? text : null;
}

function isYear(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= MIN_YEAR &&
    (value as number) <= MAX_YEAR
  );
}

function asYearRanges(value: unknown): [number, number][] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const ranges: [number, number][] = [];
  for (const range of value) {
    if (!Array.isArray(range) || range.length !== 2) {
      return null;
    }
    const [from, to]: unknown[] = range;
    if (!isYear(from) || !isYear(to) || to < from) {
      return null;
    }
    ranges.push([from, to]);
  }
  return ranges;
}

/** The entity keys to overwrite so `field` holds `value`, or null when the value has the wrong shape. */
function fieldPatch(
  target: FieldTarget,
  field: string,
  value: unknown,
): Record<string, unknown> | null {
  switch (fieldKind(target.entityType, field)) {
    case undefined:
      return null;
    case 'text': {
      const text = asText(value);
      return text === null ? null : { [field]: text };
    }
    case 'year':
      return typeof value === 'number' ? { [field]: value } : null;
    case 'coordinates':
      return asCoordinates(value);
    case 'yearRanges': {
      const ranges = asYearRanges(value);
      return ranges ? { [field]: ranges } : null;
    }
  }
}

/**
 * The target with `field` set to `value` (text trimmed), or null when the field isn't suggestable
 * for the resource or the value has the wrong shape for it.
 */
export function withFieldValue<T extends FieldTarget>(
  target: T,
  field: string,
  value: unknown,
): T | null {
  const patch = fieldPatch(target, field, value);
  return patch ? { ...target, entity: { ...target.entity, ...patch } } : null;
}

/** Deep equality for the JSON-ish values suggestions carry (numbers, strings, arrays, {lon, lat}, null). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null ||
    Array.isArray(a) !== Array.isArray(b)
  ) {
    return false;
  }
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return (
    ka.length === kb.length &&
    ka.every(
      (k, i) =>
        k === kb[i] &&
        sameValue(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
        ),
    )
  );
}

function eventYear(event: EraEvent): number {
  const match = /(?<!\d)(\d{3,4})(?!\d)/.exec(event.year);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

export function hasEvent(era: Era, event: EraEvent): boolean {
  const text = event.text.trim().toLowerCase();
  return era.events.some(
    (e) =>
      e.year.trim() === event.year.trim() &&
      e.text.trim().toLowerCase() === text,
  );
}

/** Inserts the event after the last existing event with a year at or before it (curated order kept). */
export function withEvent(era: Era, event: EraEvent): Era {
  const year = eventYear(event);
  const index = era.events.findLastIndex((e) => eventYear(e) <= year);
  const events = [...era.events];
  events.splice(index + 1, 0, { year: event.year, text: event.text });
  return { ...era, events };
}

/** Case- and whitespace-insensitive form of a list item, for "is it already there" checks and fingerprints. */
export function normalizeItemText(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function sameText(a: string, b: string): boolean {
  return normalizeItemText(a) === normalizeItemText(b);
}

function relationFor(person: Person, label: string): Relation | undefined {
  return person.relations.find((r) => sameText(r.label, label));
}

/**
 * Whether the person already has the item: an equal fact, or a relation with the same label that
 * holds every proposed value (labels, facts and values compared case- and whitespace-insensitively).
 */
export function hasItem(person: Person, proposal: ItemProposal): boolean {
  if (proposal.field === 'facts') {
    return person.facts.some((fact) => sameText(fact, proposal.item));
  }
  const relation = relationFor(person, proposal.item.label);
  return (
    relation !== undefined &&
    proposal.item.values.every((value) =>
      relation.values.some((existing) => sameText(existing, value)),
    )
  );
}

/** Values in `base` order, then the `extra` ones not already present (case- and whitespace-insensitive). */
function unionValues(
  base: readonly string[],
  extra: readonly string[],
): string[] {
  const values = [...base];
  for (const value of extra) {
    if (!values.some((existing) => sameText(existing, value))) {
      values.push(value.trim());
    }
  }
  return values;
}

/**
 * The person with the item appended: a fact goes to the end of `facts`; a relation's values join the
 * first relation with the same label (existing order kept), else the relation is appended.
 */
export function withItem(person: Person, proposal: ItemProposal): Person {
  if (proposal.field === 'facts') {
    return { ...person, facts: [...person.facts, proposal.item.trim()] };
  }
  const { label, values } = proposal.item;
  const existing = relationFor(person, label);
  if (!existing) {
    return {
      ...person,
      relations: [
        ...person.relations,
        { label: label.trim(), values: unionValues([], values) },
      ],
    };
  }
  return {
    ...person,
    relations: person.relations.map((relation) =>
      relation === existing
        ? { ...relation, values: unionValues(relation.values, values) }
        : relation,
    ),
  };
}
