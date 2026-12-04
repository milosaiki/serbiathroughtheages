import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getAtlas } from "@/services/history/historyService";
import type { Atlas } from "@/types/history";
import { isLocale } from "@srb/contracts";
import { DEFAULT_LOCALE, isSegment, LANGUAGE_TAGS, LOCALE_HEADER, LOCALES, type Locale, localeOfSegment, localePath, SEGMENTS } from "./locales";

export type LocaleParams = { locale: string };

/** The locale of a `[locale]` route; an unknown segment is a 404. */
export async function routeLocale(params: Promise<LocaleParams>): Promise<Locale> {
  const { locale } = await params;

  if (!isSegment(locale)) {
    notFound();
  }

  return localeOfSegment(locale);
}

/** The locale the proxy read from the public URL, for pages without route params (global-not-found). */
export async function requestLocale(): Promise<Locale> {
  const value = (await headers()).get(LOCALE_HEADER);
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** The locale and its atlas, the pair almost every page starts from. */
export async function localeAndAtlas(params: Promise<LocaleParams>): Promise<{ locale: Locale; atlas: Atlas }> {
  const locale = await routeLocale(params);
  return { locale, atlas: await getAtlas(locale) };
}

export function localeStaticParams(): LocaleParams[] {
  return SEGMENTS.map((locale) => ({ locale }));
}

/**
 * Canonical and hreflang links for one site path ("/battles/kosovo"). Paths are relative and resolve
 * against the root layout's `metadataBase`, so every page gets absolute URLs.
 */
export function pageAlternates(locale: Locale, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = { "x-default": localePath("sr-Cyrl", path) };
  for (const other of LOCALES) {
    languages[LANGUAGE_TAGS[other]] = localePath(other, path);
  }
  return { canonical: localePath(locale, path), languages };
}
