// A "create" suggestion's draft → defaults for the existing create form.
// The draft is untrusted and partial: only keys the form renders are kept, and only when the value
// has the right type and range. Everything else is dropped; the admin completes the rest.

import { BATTLE_TONES, DYNASTIES, PLACE_KINDS, slugSchema, type Battle, type Person, type Place, type Relation } from "@srb/contracts";
import type { DraftResource, FormModel } from "@/types/resource";
import { readCoordinates } from "@/services/sync/geo";

type Draft = Record<string, unknown>;
type Reader<T> = (value: unknown) => T | undefined;
type Spec<T> = { [K in keyof T]?: Reader<T[K]> };

const MAX_TEXT = 20000;

function text(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 && trimmed.length <= MAX_TEXT ? trimmed : undefined;
}

function year(value: unknown): number | undefined {
  const parsed = typeof value === "string" && /^-?\d{1,4}$/.test(value.trim()) ? Number(value.trim()) : value;

  if (typeof parsed !== "number" || !Number.isInteger(parsed) || parsed < -3000 || parsed > 3000) {
    return undefined;
  }

  return parsed;
}

function between(min: number, max: number): Reader<number> {
  return (value) => (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : undefined);
}

function oneOf<T extends string>(values: readonly T[]): Reader<T> {
  return (value) => (typeof value === "string" && (values as readonly string[]).includes(value) ? (value as T) : undefined);
}

function flag(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function slug(value: unknown): string | undefined {
  const result = slugSchema.safeParse(value);

  return result.success ? result.data : undefined;
}

function listOf<T>(read: Reader<T>): Reader<T[]> {
  return (value) => {
    if (!Array.isArray(value)) {
      return undefined;
    }

    const items = value.map(read).filter((item): item is T => item !== undefined);

    return items.length > 0 ? items : undefined;
  };
}

function range(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    return undefined;
  }

  const from = year(value[0]);
  const to = year(value[1]);

  return from !== undefined && to !== undefined && to >= from ? [from, to] : undefined;
}

function relation(value: unknown): Relation | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  const record = value as Draft;
  const label = text(record.label);
  const values = listOf(text)(record.values);

  return label && values ? { label, values } : undefined;
}

function mapDraft<T>(draft: Draft, spec: Spec<T>): Partial<T> {
  const values: Partial<T> = {};

  for (const key of Object.keys(spec) as Array<keyof T & string>) {
    const read = spec[key];
    const value = read ? read(draft[key]) : undefined;

    if (value !== undefined) {
      values[key] = value;
    }
  }

  return values;
}

/** Lowercase ASCII slug from a display name ("Žiča" → "zica", "Đurađ" → "djuradj"). */
export function slugify(name: string): string {
  const ascii = name.replace(/đ/g, "dj").replace(/Đ/g, "Dj").normalize("NFD").replace(/\p{M}/gu, "");
  const slugged = ascii.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  return slugged.slice(0, 64).replace(/-+$/g, "");
}

/** The draft's own id when it is a valid slug, otherwise one derived from the name. */
function draftId(draft: Draft, name: string | undefined, strip?: RegExp): string | undefined {
  const own = slug(draft.id);

  if (own) {
    return own;
  }

  if (!name) {
    return undefined;
  }

  return slug(slugify(strip ? name.replace(strip, "") : name));
}

/** `lon`/`lat` from the draft, or from a `coordinates: { lon, lat }` pair when those are missing. */
function withCoordinates<T extends { lon?: number | null; lat?: number | null }>(values: T, draft: Draft): T {
  if (values.lon !== undefined && values.lat !== undefined) {
    return values;
  }

  const point = readCoordinates(draft.coordinates);

  return point ? { ...values, lon: point.lon, lat: point.lat } : values;
}

const lon = between(-180, 180);
const lat = between(-90, 90);

const PERSON: Spec<Person> = {
  name: text,
  nameCyr: text,
  title: text,
  reignLabel: text,
  life: text,
  dynasty: oneOf(DYNASTIES),
  bio: text,
  facts: listOf(text),
  reignRanges: listOf(range),
  relations: listOf(relation),
};

const BATTLE: Spec<Battle> = {
  eraId: slug,
  year,
  dateLabel: text,
  name: text,
  place: text,
  lon,
  lat,
  participants: listOf(slug),
  notUnderRule: flag,
  tone: oneOf(BATTLE_TONES),
  result: text,
  serbianSide: text,
  opponent: text,
  summary: text,
};

const PLACE: Spec<Place> = {
  name: text,
  kind: oneOf(PLACE_KINDS),
  lon,
  lat,
  fromYear: year,
  toYear: year,
  description: text,
};

function withId<T extends { id?: string; name?: string }>(values: T, draft: Draft, strip?: RegExp): T {
  const id = draftId(draft, values.name, strip);

  return id ? { ...values, id } : values;
}

export function personDraft(draft: Draft): Partial<Person> {
  return withId(mapDraft(draft, PERSON), draft);
}

export function battleDraft(draft: Draft): Partial<Battle> {
  return withId(withCoordinates(mapDraft(draft, BATTLE), draft), draft, /^battle of (the )?/i);
}

export function placeDraft(draft: Draft): Partial<Place> {
  return withId(withCoordinates(mapDraft(draft, PLACE), draft), draft);
}

/** Create-form model prefilled from a draft. */
export function draftModel(resource: DraftResource, draft: Draft): FormModel {
  switch (resource) {
    case "people":
      return { resource, entity: personDraft(draft) };
    case "battles":
      return { resource, entity: battleDraft(draft) };
    case "places":
      return { resource, entity: placeDraft(draft) };
  }
}

export function isDraftResource(value: string): value is DraftResource {
  return value === "people" || value === "battles" || value === "places";
}
