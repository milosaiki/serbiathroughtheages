// Content domain types shared by api, web and admin.
// `Atlas` is exactly the payload of GET /v1/atlas.

import type { BattleText, CityText, DynastyText, EraText, PersonText, PlaceText, ReignText, Translations } from "./i18n.js";
import type { MediaRole, SyncEntityType } from "./sync.js";

export const PERIOD_TONES = ["medieval", "ottoman", "principality", "great-war", "royal-yugoslav", "socialist", "federal", "republic"] as const;
export type PeriodTone = (typeof PERIOD_TONES)[number];

export const BATTLE_TONES = ["win", "loss", "mixed"] as const;
export type Tone = (typeof BATTLE_TONES)[number];

export const PLACE_KINDS = ["monastery", "fortress", "mine", "site", "city", "memorial"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export const DYNASTIES = ["nemanjic", "lazarevic", "brankovic", "karadjordjevic", "obrenovic", "mrnjavcevic", "other"] as const;
export type Dynasty = (typeof DYNASTIES)[number];

export type LonLat = [number, number];

export type MapLabel = { label: string; lon: number; lat: number };

export type EraEvent = { year: string; text: string };

export type Era = {
  id: string;
  sort: number;
  short: string;
  name: string;
  yearsLabel: string;
  startYear: number;
  endYear: number;
  capital: string | null;
  peopleLabel: string;
  summary: string;
  border: LonLat[] | null;
  kosovo: LonLat[] | null;
  neighbors: MapLabel[];
  events: EraEvent[];
  /** Stored translations; the admin api returns them, the localized atlas never does. */
  translations?: Translations<EraText>;
};

export type Relation = { label: string; values: string[] };

export type Person = {
  id: string;
  name: string;
  nameCyr: string;
  title: string;
  reignLabel: string;
  reignRanges: [number, number][];
  life: string;
  dynasty: Dynasty;
  bio: string;
  facts: string[];
  relations: Relation[];
  /** Stored translations; the admin api returns them, the localized atlas never does. */
  translations?: Translations<PersonText>;
};

export type Battle = {
  id: string;
  eraId: string;
  year: number;
  dateLabel: string;
  name: string;
  place: string;
  lon: number | null;
  lat: number | null;
  participants: string[];
  notUnderRule: boolean;
  tone: Tone;
  result: string;
  serbianSide: string;
  opponent: string;
  summary: string;
  background: string | null;
  course: string | null;
  aftermath: string | null;
  facts: string[];
  /** Stored translations; the admin api returns them, the localized atlas never does. */
  translations?: Translations<BattleText>;
};

export type Reign = {
  id: string;
  sort: number;
  eraId: string;
  rulerId: string | null;
  startYear: number;
  endYear: number;
  label: string | null;
  note: string | null;
  title: string | null;
  text: string | null;
  figures: string[];
  tone: PeriodTone;
  /** Stored translations; the admin api returns them, the localized atlas never does. */
  translations?: Translations<ReignText>;
};

export type Generation = { from: string; people: string[] }[];

export type DynastyTree = {
  id: string;
  sort: number;
  label: string;
  span: string;
  name: string;
  note: string;
  generations: Generation[];
  /** Stored translations; the admin api returns them, the localized atlas never does. */
  translations?: Translations<DynastyText>;
};

export type City = { id: string; name: string; lon: number; lat: number; translations?: Translations<CityText> };

export type Place = { id: string; name: string; kind: PlaceKind; lon: number; lat: number; fromYear: number; toYear: number; description: string; translations?: Translations<PlaceText> };

/**
 * A visible Wikimedia Commons image attached to a record by the Wikipedia sync (see `MediaImage`).
 * At most one per (entityType, entityId, role). Free licenses only, so the page showing it must
 * credit it: `artist` (when known), `license` linked to `licenseUrl`, and `sourceUrl`.
 */
export type AtlasImage = {
  entityType: SyncEntityType;
  entityId: string;
  role: MediaRole;
  /** upload.wikimedia.org, ~960px wide (or the original when smaller). */
  url: string;
  /** upload.wikimedia.org 250px-wide standard thumbnail for avatars and badges; equals `url` when there is none. */
  smallUrl: string;
  /** Of the original file; use for the aspect ratio only. */
  width: number;
  height: number;
  /** Commons file description page: the attribution link. */
  sourceUrl: string;
  license: string;
  licenseUrl: string | null;
  artist: string | null;
};

export type Atlas = {
  eras: Era[];
  people: Person[];
  battles: Battle[];
  reigns: Reign[];
  dynasties: DynastyTree[];
  cities: City[];
  places: Place[];
  /** Ordered by entityType, entityId, role. */
  images: AtlasImage[];
};
