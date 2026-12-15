// Locales and per-record content translations, shared by api, web and admin.
//
// Records are authored in English. Each content record has an optional `translations.sr` holding the
// Serbian text in Cyrillic: a partial overlay of the record's text fields. Serbian Latin is never stored;
// it is transliterated from the Cyrillic. `localizeAtlas` turns a stored atlas into the one a locale sees.

import type { Atlas, Battle, City, DynastyTree, Era, EraEvent, Person, Place, Reign, Relation } from "./content.js";

export const LOCALES = ["sr-Cyrl", "sr-Latn", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "sr-Cyrl";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

// --- Translation overlays -----------------------------------------------------------------------

export type EraText = {
  short?: string;
  name?: string;
  yearsLabel?: string;
  peopleLabel?: string;
  summary?: string;
  /** Neighbour labels, matched to `neighbors` by index. */
  neighbors?: string[];
  /** Serbian `events`, paired with the English ones in order by year; unpaired English events stay English. */
  events?: EraEvent[];
};

export type PersonText = {
  /** Falls back to `nameCyr`. */
  name?: string;
  title?: string;
  reignLabel?: string;
  life?: string;
  bio?: string;
  /** Replaces `facts` as a whole. */
  facts?: string[];
  /** Replaces `relations` as a whole; person ids in `values` stay as they are. */
  relations?: Relation[];
};

export type BattleText = {
  dateLabel?: string;
  name?: string;
  place?: string;
  result?: string;
  serbianSide?: string;
  opponent?: string;
  summary?: string;
  background?: string;
  course?: string;
  aftermath?: string;
  /** Replaces `facts` as a whole. */
  facts?: string[];
};

export type ReignText = { label?: string; note?: string; title?: string; text?: string };

export type DynastyText = {
  label?: string;
  span?: string;
  name?: string;
  note?: string;
  /** The `from` label of each branch, matched to `generations` by index. */
  generations?: string[][];
};

export type CityText = { name?: string };

export type PlaceText = { name?: string; description?: string };

/** Stored translations of one record. Only Serbian (Cyrillic) is stored. */
export type Translations<T> = { sr?: T };

// --- Cyrillic -> Latin --------------------------------------------------------------------------

const LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "đ", е: "e", ж: "ž", з: "z", и: "i", ј: "j", к: "k", л: "l", љ: "lj", м: "m",
  н: "n", њ: "nj", о: "o", п: "p", р: "r", с: "s", т: "t", ћ: "ć", у: "u", ф: "f", х: "h", ц: "c", ч: "č", џ: "dž", ш: "š",
};

function isUpper(char: string | undefined): boolean {
  return char !== undefined && char !== char.toLowerCase() && char === char.toUpperCase();
}

function isLetter(char: string | undefined): boolean {
  return char !== undefined && char.toLowerCase() !== char.toUpperCase();
}

/** A capital digraph (Љ, Њ, Џ) is all caps inside an all-caps word ("ЉУБОВ" -> "LJUBOV") and title case otherwise ("Љубав" -> "Ljubav"). */
function upperLatin(latin: string, prev: string | undefined, next: string | undefined): string {
  const capital = latin.charAt(0).toUpperCase() + latin.slice(1);
  if (latin.length === 1) {
    return capital;
  }

  if (isUpper(next) || (!isLetter(next) && isUpper(prev))) {
    return latin.toUpperCase();
  }

  return capital;
}

/** Serbian Cyrillic to Serbian Latin (gajica). Anything that is not Serbian Cyrillic is kept as is. */
export function toLatin(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const lower = char.toLowerCase();
    const latin = LATIN[lower];
    if (latin === undefined) {
      out += char;
      continue;
    }

    out += char === lower ? latin : upperLatin(latin, text[i - 1], text[i + 1]);
  }
  return out;
}

// --- Localizing records -------------------------------------------------------------------------

type Script = (text: string) => string;

const keepScript: Script = (text) => text;

function pick(base: string, overlay: string | undefined, script: Script): string {
  return script(overlay ?? base);
}

function pickNullable(base: string | null, overlay: string | undefined, script: Script): string | null {
  if (overlay !== undefined) {
    return script(overlay);
  }

  return base === null ? null : script(base);
}

/** Index-matched labels: an overlay that no longer lines up with the record falls back per item. */
function pickAt(base: string, overlay: string[] | undefined, index: number, script: Script): string {
  return script(overlay?.[index] ?? base);
}

/** The first 3–4 digit number in a year label ("1250s" and "1250-их" both give "1250"), else the label. */
function eventYearKey(year: string): string {
  return /(?<!\d)\d{3,4}(?!\d)/.exec(year)?.[0] ?? year.trim();
}

/**
 * Pairs each English event, in order, with the next Serbian event of the same year. An English event
 * with no Serbian pair (e.g. one accepted from wiki-sync after the list was translated) stays in English
 * instead of disappearing; a Serbian event whose English original is gone is dropped.
 */
function localizeEvents(events: EraEvent[], overlay: EraEvent[] | undefined): EraEvent[] {
  if (overlay === undefined) {
    return events;
  }

  let next = 0;
  return events.map((event) => {
    const key = eventYearKey(event.year);
    const match = overlay.findIndex((sr, i) => i >= next && eventYearKey(sr.year) === key);
    if (match === -1) {
      return event;
    }

    next = match + 1;
    return overlay[match];
  });
}

function localizeEra(era: Era, sr: EraText | undefined, script: Script): Era {
  const events = localizeEvents(era.events, sr?.events);
  return {
    ...era,
    short: pick(era.short, sr?.short, script),
    name: pick(era.name, sr?.name, script),
    yearsLabel: pick(era.yearsLabel, sr?.yearsLabel, script),
    peopleLabel: pick(era.peopleLabel, sr?.peopleLabel, script),
    summary: pick(era.summary, sr?.summary, script),
    neighbors: era.neighbors.map((n, i) => ({ ...n, label: pickAt(n.label, sr?.neighbors, i, script) })),
    events: events.map((e) => ({ year: script(e.year), text: script(e.text) })),
  };
}

function localizeRelations(relations: Relation[], script: Script): Relation[] {
  // Values are person ids (lowercase ASCII slugs, untouched by transliteration) or free text.
  return relations.map((r) => ({ label: script(r.label), values: r.values.map(script) }));
}

function localizePerson(person: Person, sr: PersonText | undefined, script: Script): Person {
  return {
    ...person,
    name: script(sr?.name ?? person.nameCyr),
    title: pick(person.title, sr?.title, script),
    reignLabel: pick(person.reignLabel, sr?.reignLabel, script),
    life: pick(person.life, sr?.life, script),
    bio: pick(person.bio, sr?.bio, script),
    facts: (sr?.facts ?? person.facts).map(script),
    relations: localizeRelations(sr?.relations ?? person.relations, script),
  };
}

function localizeBattle(battle: Battle, sr: BattleText | undefined, script: Script): Battle {
  return {
    ...battle,
    dateLabel: pick(battle.dateLabel, sr?.dateLabel, script),
    name: pick(battle.name, sr?.name, script),
    place: pick(battle.place, sr?.place, script),
    result: pick(battle.result, sr?.result, script),
    serbianSide: pick(battle.serbianSide, sr?.serbianSide, script),
    opponent: pick(battle.opponent, sr?.opponent, script),
    summary: pick(battle.summary, sr?.summary, script),
    background: pickNullable(battle.background, sr?.background, script),
    course: pickNullable(battle.course, sr?.course, script),
    aftermath: pickNullable(battle.aftermath, sr?.aftermath, script),
    facts: (sr?.facts ?? battle.facts).map(script),
  };
}

function localizeReign(reign: Reign, sr: ReignText | undefined, script: Script): Reign {
  return {
    ...reign,
    label: pickNullable(reign.label, sr?.label, script),
    note: pickNullable(reign.note, sr?.note, script),
    title: pickNullable(reign.title, sr?.title, script),
    text: pickNullable(reign.text, sr?.text, script),
  };
}

function localizeDynasty(dynasty: DynastyTree, sr: DynastyText | undefined, script: Script): DynastyTree {
  return {
    ...dynasty,
    label: pick(dynasty.label, sr?.label, script),
    span: pick(dynasty.span, sr?.span, script),
    name: pick(dynasty.name, sr?.name, script),
    note: pick(dynasty.note, sr?.note, script),
    generations: dynasty.generations.map((gen, g) =>
      gen.map((branch, b) => ({ ...branch, from: pickAt(branch.from, sr?.generations?.[g], b, script) })),
    ),
  };
}

function localizeCity(city: City, sr: CityText | undefined, script: Script): City {
  return { ...city, name: pick(city.name, sr?.name, script) };
}

function localizePlace(place: Place, sr: PlaceText | undefined, script: Script): Place {
  return { ...place, name: pick(place.name, sr?.name, script), description: pick(place.description, sr?.description, script) };
}

/** Drops `translations` from a record: the localized atlas never carries them. */
function bare<T extends { translations?: unknown }>(record: T): T {
  const rest = { ...record };
  delete rest.translations;
  return rest;
}

function stripTranslations(atlas: Atlas): Atlas {
  return {
    ...atlas,
    eras: atlas.eras.map(bare),
    people: atlas.people.map(bare),
    battles: atlas.battles.map(bare),
    reigns: atlas.reigns.map(bare),
    dynasties: atlas.dynasties.map(bare),
    cities: atlas.cities.map(bare),
    places: atlas.places.map(bare),
  };
}

function localizeSerbian(atlas: Atlas, script: Script): Atlas {
  return {
    ...atlas,
    eras: atlas.eras.map((r) => localizeEra(bare(r), r.translations?.sr, script)),
    people: atlas.people.map((r) => localizePerson(bare(r), r.translations?.sr, script)),
    battles: atlas.battles.map((r) => localizeBattle(bare(r), r.translations?.sr, script)),
    reigns: atlas.reigns.map((r) => localizeReign(bare(r), r.translations?.sr, script)),
    dynasties: atlas.dynasties.map((r) => localizeDynasty(bare(r), r.translations?.sr, script)),
    cities: atlas.cities.map((r) => localizeCity(bare(r), r.translations?.sr, script)),
    places: atlas.places.map((r) => localizePlace(bare(r), r.translations?.sr, script)),
  };
}

/**
 * The atlas as `locale` sees it, without `translations`. English is the authored text. Serbian overlays
 * `translations.sr` (falling back to English per field); Serbian Latin transliterates that result.
 */
export function localizeAtlas(atlas: Atlas, locale: Locale): Atlas {
  if (locale === "en") {
    return stripTranslations(atlas);
  }

  return localizeSerbian(atlas, locale === "sr-Latn" ? toLatin : keepScript);
}
