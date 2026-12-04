// Locale <-> URL mapping. Pure: used by the proxy, server pages and client components alike.
//
// Serbian Cyrillic is the default and lives at the unprefixed URLs ("/", "/battles"); the proxy rewrites
// those to the internal `cyr` segment. Serbian Latin lives under "/lat", English under "/en".
import { DEFAULT_LOCALE, type Locale } from "@srb/contracts";

export type { Locale } from "@srb/contracts";
export { DEFAULT_LOCALE, LOCALES } from "@srb/contracts";

/** The `[locale]` route segment of each locale. */
export const SEGMENTS = ["cyr", "lat", "en"] as const;
export type Segment = (typeof SEGMENTS)[number];

/** Request header the proxy sets to the locale of the public URL, for pages that get no route params (global-not-found). */
export const LOCALE_HEADER = "x-site-locale";

const LOCALE_OF: Record<Segment, Locale> = { cyr: "sr-Cyrl", lat: "sr-Latn", en: "en" };
const SEGMENT_OF: Record<Locale, Segment> = { "sr-Cyrl": "cyr", "sr-Latn": "lat", en: "en" };

/** Each language's own name for itself, for the switcher: never translated or transliterated. */
export const LANGUAGE_NAMES: Record<Locale, { short: string; long: string }> = {
  "sr-Cyrl": { short: "Ћир", long: "Српски (ћирилица)" },
  "sr-Latn": { short: "Lat", long: "Srpski (latinica)" },
  en: { short: "EN", long: "English" },
};

/** BCP 47 tags for `<html lang>` and hreflang. */
export const LANGUAGE_TAGS: Record<Locale, string> = { "sr-Cyrl": "sr-Cyrl", "sr-Latn": "sr-Latn", en: "en" };

export function isSegment(value: unknown): value is Segment {
  return typeof value === "string" && (SEGMENTS as readonly string[]).includes(value);
}

export function localeOfSegment(segment: Segment): Locale {
  return LOCALE_OF[segment];
}

export function segmentOf(locale: Locale): Segment {
  return SEGMENT_OF[locale];
}

/** The public URL path prefix: "" for the default locale, "/lat" or "/en" otherwise. */
export function urlPrefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${SEGMENT_OF[locale]}`;
}

/** A site path ("/battles/kosovo", "/") as `locale` serves it. A query string is kept. */
export function localePath(locale: Locale, path: string): string {
  const prefix = urlPrefix(locale);

  if (prefix === "") {
    return path;
  }

  if (path === "/" || path.startsWith("/?")) {
    return prefix + path.slice(1);
  }

  return prefix + path;
}

/**
 * The site path without any locale prefix. Accepts public URLs ("/lat/battles") and the internal
 * rewritten ones ("/cyr/battles"), so server and client renders agree on the result.
 */
export function stripLocale(pathname: string): string {
  const match = /^\/(cyr|lat|en)(?=\/|$)/.exec(pathname);

  if (!match) {
    return pathname || "/";
  }

  return pathname.slice(match[0].length) || "/";
}

/** The locale a public URL path is served in. */
export function localeOfPath(pathname: string): Locale {
  const match = /^\/(lat|en)(?=\/|$)/.exec(pathname);
  return match ? LOCALE_OF[match[1] as Segment] : DEFAULT_LOCALE;
}
