"use client";

import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, isSegment, type Locale, localeOfSegment } from "@/services/i18n/locales";

/** The locale of the current `[locale]` route, for client components that receive no props (error, not-found, loading). */
export function useRouteLocale(): Locale {
  const params = useParams<{ locale?: string }>();
  return isSegment(params.locale) ? localeOfSegment(params.locale) : DEFAULT_LOCALE;
}
