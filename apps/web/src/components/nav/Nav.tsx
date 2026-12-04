"use client";

import { usePathname } from "next/navigation";
import NavView from "@/ui/nav/Nav";
import { useToneStore } from "@/store/toneStore";
import { TONES } from "@/services/history/tone";
import { LANGUAGE_NAMES, LANGUAGE_TAGS, LOCALES, type Locale, localePath, stripLocale } from "@/services/i18n/locales";
import { format, getMessages } from "@/services/i18n/messages";
import type { ImageVM } from "@/types/history";

const SECTIONS = [
  { path: "/", key: "atlas" },
  { path: "/dynasties", key: "dynasties" },
  { path: "/battles", key: "battles" },
] as const;

function isActive(path: string, section: string): boolean {
  if (section === "/") {
    return path === "/";
  }
  return path.startsWith(section);
}

function languages(current: Locale, path: string) {
  return LOCALES.map((locale) => ({
    locale,
    href: localePath(locale, path),
    short: LANGUAGE_NAMES[locale].short,
    long: LANGUAGE_NAMES[locale].long,
    lang: LANGUAGE_TAGS[locale],
    active: locale === current,
  }));
}

type NavProps = { locale: Locale; eraArms: Record<string, ImageVM> };

/** `eraArms`: era id → Commons coat of arms; the badge shows the current era's, else the drawn emblem. */
export default function Nav({ locale, eraArms }: NavProps) {
  // The server sees the rewritten "/cyr/..." path and the browser the public one; both strip to the same site path.
  const path = stripLocale(usePathname());
  const toneId = useToneStore((s) => s.tone);
  const eraId = useToneStore((s) => s.eraId);
  const arms = eraId ? (eraArms[eraId] ?? null) : null;
  const m = getMessages(locale);
  const items = SECTIONS.map((s) => ({ href: localePath(locale, s.path), label: m.nav[s.key], active: isActive(path, s.path) }));

  return (
    <NavView
      locale={locale}
      items={items}
      languages={languages(locale, path)}
      emblem={TONES[toneId].emblem}
      arms={arms}
      sub={format(m.brand.sub, { realm: m.realms[toneId] })}
    />
  );
}
