// Interface strings. Pure: server pages and client components read them the same way.
//
// Only English and Serbian Cyrillic are written by hand. Serbian Latin is transliterated from the
// Cyrillic, so the two Serbian scripts can never drift apart. Placeholders look like "{name}".
import { toLatin, type Locale } from "@srb/contracts";
import type { Dynasty, PeriodTone, PlaceKind } from "@/types/history";
import type { MapViewId } from "@/services/geo/view";
import { EN } from "./en";
import { SR_CYRL } from "./sr";

/** Plural forms by CLDR category; Serbian needs all three, English uses `one`/`other` (`few` = `other`). */
export type Plural = { one: string; few: string; other: string };

export type Messages = {
  meta: { siteName: string; title: string; description: string };
  brand: { title: string; homeAria: string; sub: string };
  nav: { label: string; atlas: string; dynasties: string; battles: string; skip: string; language: string };
  common: { close: string; back: string; tryAgain: string; loading: string };
  error: { eyebrow: string; title: string; body: string };
  notFound: { title: string; body: string; back: string };
  atlasEmpty: { eyebrow: string; title: string; body: string };
  intro: { eyebrow: string; from: string; raska: string; to: string; republic: string; body: string; scroll: string };
  ruler: { label: string; prev: string; next: string; play: string; pause: string; playAria: string; pauseAria: string };
  step: { era: string; battles: string; battlesCount: Plural; noBattles: string; also: string };
  map: {
    label: string;
    summary: string;
    state: string;
    battle: string;
    place: string;
    modernBorders: string;
    previousEra: string;
    view: string;
    viewAria: string;
    zoomIn: string;
    zoomOut: string;
    zoomReset: string;
    views: Record<MapViewId, string>;
    noStateYears: string;
    noStateTitle: string;
    noStateBody: string;
    openBattle: string;
    today: string;
    seas: { adriatic: string; ionian: string; aegean: string; black: string };
    kosovoUnderUn: string;
    kosovoDeclared: string;
  };
  placeKinds: Record<PlaceKind, string>;
  realms: Record<PeriodTone, string>;
  dynasties: Record<Dynasty, string>;
  battles: { eyebrow: string; every: string; all: string; filterAria: string; empty: string; title: string };
  battle: {
    backToMap: string;
    earlier: string;
    later: string;
    place: string;
    outcome: string;
    serbianSide: string;
    opponent: string;
    outsideMap: string;
    whatHappened: string;
    background: string;
    course: string;
    aftermath: string;
    keyFacts: string;
    ruler: string;
    tookPart: string;
    sameReign: string;
  };
  dynasty: { eyebrow: string; tabsAria: string };
  person: {
    reign: string;
    lived: string;
    house: string;
    family: string;
    noFamily: string;
    openTree: string;
    battles: string;
    noBattles: string;
    foughtIn: string;
    underRule: string;
    legend: string;
    notFound: string;
    figure: string;
    fallback: string;
  };
  media: { arms: string; flag: string; portrait: string; portraitTitle: string; imageTitle: string; freeLicense: string; unknownAuthor: string; publicDomain: string; newTab: string };
};

/** Applies `fn` to every string in a messages tree. */
function mapStrings<T>(value: T, fn: (text: string) => string): T {
  if (typeof value === "string") {
    return fn(value) as T;
  }

  if (typeof value !== "object" || value === null) {
    return value;
  }

  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    out[key] = mapStrings(child, fn);
  }
  return out as T;
}

/** Transliterates the text but keeps "{placeholder}" names intact. */
function latinTemplate(text: string): string {
  return text
    .split(/(\{[a-zA-Z]+\})/)
    .map((part) => (/^\{[a-zA-Z]+\}$/.test(part) ? part : toLatin(part)))
    .join("");
}

const SR_LATN: Messages = mapStrings(SR_CYRL, latinTemplate);

const MESSAGES: Record<Locale, Messages> = { "sr-Cyrl": SR_CYRL, "sr-Latn": SR_LATN, en: EN };

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}

/** Fills "{name}" placeholders. A missing value leaves the placeholder visible, so it shows up in review. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z]+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

const PLURAL_RULES = new Map<Locale, Intl.PluralRules>();

function pluralRules(locale: Locale): Intl.PluralRules {
  const cached = PLURAL_RULES.get(locale);
  if (cached) {
    return cached;
  }

  const rules = new Intl.PluralRules(locale === "en" ? "en" : "sr");
  PLURAL_RULES.set(locale, rules);
  return rules;
}

/** The plural form for `n`, with "{n}" filled in. */
export function plural(locale: Locale, forms: Plural, n: number): string {
  const category = pluralRules(locale).select(n);
  const template = category === "one" ? forms.one : category === "few" ? forms.few : forms.other;
  return format(template, { n });
}
