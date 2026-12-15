// Write-side validation shared by the API (request bodies) and the admin (forms).
// Objects are strict: unknown keys are rejected (mass-assignment defence).
// `*CreateSchema` includes the slug id; `*UpdateSchema` omits it — ids are immutable
// and come from the URL on PUT. Reign ids are server-generated UUIDs.

import { z } from "zod";
import { BATTLE_TONES, DYNASTIES, PERIOD_TONES, PLACE_KINDS } from "./content.js";

export const slugSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and single hyphens")
  .refine((value) => value !== "new", "\"new\" is reserved");

const text = z.string().trim().min(1, "Required").max(20000);
const optionalText = z.string().trim().max(20000).nullable();
const year = z.number().int().min(-3000).max(3000);
const sort = z.number().int().min(0).max(32767);
const lon = z.number().min(-180).max(180);
const lat = z.number().min(-90).max(90);
const lonLat = z.tuple([lon, lat]);
const ring = z.array(lonLat).min(3, "A border ring needs at least 3 points").nullable();

// Translation overlays (see i18n.ts). Every field is optional: a missing one falls back to English.
const tr = text.optional();
const trList = z.array(text).optional();

function translationsOf<T extends z.ZodType>(overlay: T) {
  return z.strictObject({ sr: overlay.optional() }).optional();
}

const eraTranslations = translationsOf(
  z.strictObject({
    short: tr,
    name: tr,
    yearsLabel: tr,
    peopleLabel: tr,
    summary: tr,
    neighbors: trList,
    events: z.array(z.strictObject({ year: text, text })).optional(),
  }),
);

const personTranslations = translationsOf(
  z.strictObject({
    name: tr,
    title: tr,
    reignLabel: tr,
    life: tr,
    bio: tr,
    facts: trList,
    relations: z.array(z.strictObject({ label: text, values: z.array(text).min(1) })).optional(),
  }),
);

const battleTranslations = translationsOf(
  z.strictObject({
    dateLabel: tr,
    name: tr,
    place: tr,
    result: tr,
    serbianSide: tr,
    opponent: tr,
    summary: tr,
    background: tr,
    course: tr,
    aftermath: tr,
    facts: trList,
  }),
);

const reignTranslations = translationsOf(z.strictObject({ label: tr, note: tr, title: tr, text: tr }));

const dynastyTranslations = translationsOf(
  z.strictObject({ label: tr, span: tr, name: tr, note: tr, generations: z.array(z.array(text)).optional() }),
);

const cityTranslations = translationsOf(z.strictObject({ name: tr }));

const placeTranslations = translationsOf(z.strictObject({ name: tr, description: tr }));

function yearsInOrder<T extends { startYear: number; endYear: number }>(value: T): boolean {
  return value.endYear >= value.startYear;
}

const yearsMessage = { message: "End year must be on or after start year", path: ["endYear"] };

const eraBase = z.strictObject({
  sort,
  short: text,
  name: text,
  yearsLabel: text,
  startYear: year,
  endYear: year,
  capital: slugSchema.nullable(),
  peopleLabel: text,
  summary: text,
  border: ring,
  kosovo: ring,
  neighbors: z.array(z.strictObject({ label: text, lon, lat })),
  events: z.array(z.strictObject({ year: text, text })),
  translations: eraTranslations,
});

const personBase = z.strictObject({
  name: text,
  nameCyr: text,
  title: text,
  reignLabel: text,
  reignRanges: z.array(z.tuple([year, year]).refine(([from, to]) => to >= from, "Range end must be on or after start")),
  life: text,
  dynasty: z.enum(DYNASTIES),
  bio: text,
  facts: z.array(text),
  relations: z.array(z.strictObject({ label: text, values: z.array(text).min(1) })),
  translations: personTranslations,
});

const battleBase = z.strictObject({
  eraId: slugSchema,
  year,
  dateLabel: text,
  name: text,
  place: text,
  lon: lon.nullable(),
  lat: lat.nullable(),
  participants: z.array(slugSchema),
  notUnderRule: z.boolean(),
  tone: z.enum(BATTLE_TONES),
  result: text,
  serbianSide: text,
  opponent: text,
  summary: text,
  background: optionalText,
  course: optionalText,
  aftermath: optionalText,
  facts: z.array(text),
  translations: battleTranslations,
});

const reignBase = z.strictObject({
  sort,
  eraId: slugSchema,
  rulerId: slugSchema.nullable(),
  startYear: year,
  endYear: year,
  label: optionalText,
  note: optionalText,
  title: optionalText,
  text: optionalText,
  figures: z.array(slugSchema),
  tone: z.enum(PERIOD_TONES),
  translations: reignTranslations,
});

const dynastyBase = z.strictObject({
  sort,
  label: text,
  span: text,
  name: text,
  note: text,
  generations: z.array(z.array(z.strictObject({ from: text, people: z.array(slugSchema).min(1) })).min(1)).min(1),
  translations: dynastyTranslations,
});

const cityBase = z.strictObject({ name: text, lon, lat, translations: cityTranslations });

const placeBase = z.strictObject({
  name: text,
  kind: z.enum(PLACE_KINDS),
  lon,
  lat,
  fromYear: year,
  toYear: year,
  description: text,
  translations: placeTranslations,
});

const withId = { id: slugSchema };

function coordsPaired(b: { lon: number | null; lat: number | null }): boolean {
  return (b.lon === null) === (b.lat === null);
}

function rulerOrTitle(r: { rulerId: string | null; title: string | null }): boolean {
  return r.rulerId !== null || (r.title !== null && r.title.length > 0);
}

function placeYearsInOrder(p: { fromYear: number; toYear: number }): boolean {
  return p.toYear >= p.fromYear;
}

const coordsMessage = { message: "Longitude and latitude must both be set or both be empty", path: ["lat"] };
const rulerOrTitleMessage = { message: "A reign needs a ruler or a title", path: ["title"] };
const placeYearsMessage = { message: "To year must be on or after from year", path: ["toYear"] };

// zod 4 forbids .extend() on refined schemas, so refinements are applied after extending the base.
export const eraCreateSchema = eraBase.extend(withId).refine(yearsInOrder, yearsMessage);
export const eraUpdateSchema = eraBase.refine(yearsInOrder, yearsMessage);
export const personCreateSchema = personBase.extend(withId);
export const personUpdateSchema = personBase;
export const battleCreateSchema = battleBase.extend(withId).refine(coordsPaired, coordsMessage);
export const battleUpdateSchema = battleBase.refine(coordsPaired, coordsMessage);
export const reignCreateSchema = reignBase.refine(yearsInOrder, yearsMessage).refine(rulerOrTitle, rulerOrTitleMessage);
export const reignUpdateSchema = reignCreateSchema;
export const dynastyCreateSchema = dynastyBase.extend(withId);
export const dynastyUpdateSchema = dynastyBase;
export const cityCreateSchema = cityBase.extend(withId);
export const cityUpdateSchema = cityBase;
export const placeCreateSchema = placeBase.extend(withId).refine(placeYearsInOrder, placeYearsMessage);
export const placeUpdateSchema = placeBase.refine(placeYearsInOrder, placeYearsMessage);

export type EraCreate = z.infer<typeof eraCreateSchema>;
export type EraUpdate = z.infer<typeof eraUpdateSchema>;
export type PersonCreate = z.infer<typeof personCreateSchema>;
export type PersonUpdate = z.infer<typeof personUpdateSchema>;
export type BattleCreate = z.infer<typeof battleCreateSchema>;
export type BattleUpdate = z.infer<typeof battleUpdateSchema>;
export type ReignCreate = z.infer<typeof reignCreateSchema>;
export type ReignUpdate = z.infer<typeof reignUpdateSchema>;
export type DynastyCreate = z.infer<typeof dynastyCreateSchema>;
export type DynastyUpdate = z.infer<typeof dynastyUpdateSchema>;
export type CityCreate = z.infer<typeof cityCreateSchema>;
export type CityUpdate = z.infer<typeof cityUpdateSchema>;
export type PlaceCreate = z.infer<typeof placeCreateSchema>;
export type PlaceUpdate = z.infer<typeof placeUpdateSchema>;

export const loginSchema = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export type LoginInput = z.infer<typeof loginSchema>;
