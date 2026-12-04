// Diff rules between curated values and Wikidata facts, limited to WIKIDATA_SUGGESTABLE_FIELDS.
import { WIKIDATA_SUGGESTABLE_FIELDS } from '@srb/contracts';
import type { Coordinates, WikidataFacts } from './wiki-page.js';

/** Coordinates closer than this are the same place (Wikidata and curated pins rarely agree to the metre). */
export const COORDINATE_TOLERANCE_KM = 1;

const EARTH_RADIUS_KM = 6371.0088;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle (haversine) distance in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function coordinatesDiffer(
  current: Coordinates | null,
  proposed: Coordinates,
): boolean {
  return (
    current === null || distanceKm(current, proposed) > COORDINATE_TOLERANCE_KM
  );
}

/** 4 decimals is about 11 m: plenty for an atlas pin, and stable for fingerprints. */
export function roundCoordinates(c: Coordinates): Coordinates {
  return {
    lon: Math.round(c.lon * 1e4) / 1e4,
    lat: Math.round(c.lat * 1e4) / 1e4,
  };
}

// ---- life ("c. 1329–1389") -------------------------------------------------------------------

type YearSpan = { year: number; start: number; end: number };

export type ParsedLife = { birth: YearSpan | null; death: YearSpan | null };

const IMPRECISE = /\b(after|before|or)\b|\?|\d{3,4}s\b|\d\/\d/i;

/** First plain year in `text`, with its offset (plus `base`); null when imprecise ("after 1207", "1360s", "1174/75", "?"). */
function yearSpan(text: string, base: number): YearSpan | null {
  if (IMPRECISE.test(text)) {
    return null;
  }
  const match = /(?<!\d)(\d{3,4})(?!\d)/.exec(text);
  if (!match) {
    return null;
  }
  const start = base + match.index;
  return { year: Number(match[1]), start, end: start + match[1].length };
}

/** Parses the curated `life` label: "1174/75–1236", "c. 1335 – after 1395", "b. 1945", "d. 1389", "fl. 1208–1243". */
export function parseLife(life: string): ParsedLife {
  if (/^fl\.?\s/i.test(life)) {
    return { birth: null, death: null };
  }
  if (/^(b\.|born\b)/i.test(life)) {
    return { birth: yearSpan(life, 0), death: null };
  }
  if (/^(d\.|died\b)/i.test(life)) {
    return { birth: null, death: yearSpan(life, 0) };
  }
  const dash = /\s*[–—-]\s*/.exec(life);
  if (!dash) {
    return { birth: null, death: null };
  }
  const rightStart = dash.index + dash[0].length;
  return {
    birth: yearSpan(life.slice(0, dash.index), 0),
    death: yearSpan(life.slice(rightStart), rightStart),
  };
}

/**
 * New life label when Wikidata's birth or death year differs exactly from the curated one, keeping
 * the curated wording ("c. 1329–1389" becomes "c. 1331–1389"). Null when nothing comparable differs.
 * Years missing or imprecise on either side are not compared.
 */
export function proposeLife(
  life: string,
  birthYear: number | null,
  deathYear: number | null,
): string | null {
  const label = life.trim();
  const parsed = parseLife(label);
  const replacements: { span: YearSpan; year: number }[] = [];
  if (parsed.birth && birthYear !== null && parsed.birth.year !== birthYear) {
    replacements.push({ span: parsed.birth, year: birthYear });
  }
  if (parsed.death && deathYear !== null && parsed.death.year !== deathYear) {
    replacements.push({ span: parsed.death, year: deathYear });
  }
  if (replacements.length === 0) {
    return null;
  }
  let next = label;
  for (const { span, year } of replacements.sort(
    (a, b) => b.span.start - a.span.start,
  )) {
    next = `${next.slice(0, span.start)}${year}${next.slice(span.end)}`;
  }
  return next;
}

// ---- per-resource diff -----------------------------------------------------------------------

export type FieldChange = {
  field: string;
  current: unknown;
  proposed: unknown;
};

/** The subset of an entity the differ reads; the contract entities fit it structurally. */
export type DiffableEntity =
  | { entityType: 'people'; nameCyr: string; life: string }
  | {
      entityType: 'battles';
      year: number;
      lon: number | null;
      lat: number | null;
    }
  | { entityType: 'places' | 'cities'; lon: number; lat: number }
  | { entityType: 'eras' | 'dynasties' };

function normalizeName(name: string): string {
  return name.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The curated Cyrillic name is fine if it equals the Serbian label or any Cyrillic alias. */
function nameCyrChange(
  current: string,
  facts: WikidataFacts,
): FieldChange | null {
  const [label] = facts.cyrillicNames;
  if (label === undefined) {
    return null;
  }
  const known = new Set(facts.cyrillicNames.map(normalizeName));
  if (known.has(normalizeName(current))) {
    return null;
  }
  return { field: 'nameCyr', current, proposed: label };
}

/** Exact year comparison against P585 (or P580). A curated year inside a P580–P582 range is not a difference. */
function battleYearChange(
  current: number,
  facts: WikidataFacts,
): FieldChange | null {
  const proposed = facts.pointInTime ?? facts.startYear;
  if (proposed === null || proposed === current) {
    return null;
  }
  const withinRange =
    facts.pointInTime === null &&
    facts.startYear !== null &&
    facts.endYear !== null &&
    current >= facts.startYear &&
    current <= facts.endYear;
  if (withinRange) {
    return null;
  }
  return { field: 'year', current, proposed };
}

function coordinatesChange(
  current: Coordinates | null,
  facts: WikidataFacts,
): FieldChange | null {
  if (
    facts.coordinates === null ||
    !coordinatesDiffer(current, facts.coordinates)
  ) {
    return null;
  }
  return {
    field: 'coordinates',
    current,
    proposed: roundCoordinates(facts.coordinates),
  };
}

function changesFor(
  entity: DiffableEntity,
  facts: WikidataFacts,
): (FieldChange | null)[] {
  switch (entity.entityType) {
    case 'people': {
      const life = proposeLife(entity.life, facts.birthYear, facts.deathYear);
      return [
        nameCyrChange(entity.nameCyr, facts),
        life === null
          ? null
          : { field: 'life', current: entity.life, proposed: life },
      ];
    }
    case 'battles': {
      const current =
        entity.lon === null || entity.lat === null
          ? null
          : { lon: entity.lon, lat: entity.lat };
      return [
        battleYearChange(entity.year, facts),
        coordinatesChange(current, facts),
      ];
    }
    case 'places':
    case 'cities':
      return [coordinatesChange({ lon: entity.lon, lat: entity.lat }, facts)];
    case 'eras':
    case 'dynasties':
      return [];
  }
}

/** Field changes Wikidata proposes for one entity, restricted to WIKIDATA_SUGGESTABLE_FIELDS. */
export function diffAgainstWikidata(
  entity: DiffableEntity,
  facts: WikidataFacts,
): FieldChange[] {
  const allowed: readonly string[] = WIKIDATA_SUGGESTABLE_FIELDS[entity.entityType];
  return changesFor(entity, facts).filter(
    (change): change is FieldChange =>
      change !== null && allowed.includes(change.field),
  );
}
