import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import Emblem from "@/ui/emblem/Emblem";
import type { EmblemKind } from "@/services/history/tone";
import { type Locale, localePath } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";
import type { ImageVM } from "@/types/history";

export type NavItem = { href: string; label: string; active: boolean };
export type LanguageItem = { locale: Locale; href: string; short: string; long: string; lang: string; active: boolean };

type NavProps = { locale: Locale; items: NavItem[]; languages: LanguageItem[]; emblem: EmblemKind; arms: ImageVM | null; sub: string };

/** A full page load, not a client navigation: the whole document (lang, metadata, content) changes language. */
function Languages({ label, languages }: { label: string; languages: LanguageItem[] }) {
  return (
    <ul className="langs" aria-label={label}>
      {languages.map((l) => (
        <li key={l.locale}>
          <a className="lang" href={l.href} hrefLang={l.lang} lang={l.lang} title={l.long} aria-current={l.active ? "true" : undefined}>
            <span aria-hidden="true">{l.short}</span>
            <span className="vh">{l.long}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function Nav({ locale, items, languages, emblem, arms, sub }: NavProps) {
  const m = getMessages(locale);
  return (
    <header className="header">
      <Link href={localePath(locale, "/")} className="brand" aria-label={m.brand.homeAria}>
        <span className="brand-mark" aria-hidden="true" style={{ overflow: "hidden" }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={arms?.src ?? emblem} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }} style={{ display: "flex" }}>
              <Emblem kind={emblem} image={arms} size={34} eager />
            </motion.span>
          </AnimatePresence>
        </span>
        <span>
          <span className="brand-title" style={{ display: "block" }}>{m.brand.title}</span>
          <span className="brand-sub" style={{ display: "block" }}>{sub}</span>
        </span>
      </Link>
      <div className="header-end">
        <nav aria-label={m.nav.label} className="nav">
          {items.map((item) => (
            <Link key={item.href} href={item.href} className="navlink" aria-current={item.active ? "page" : undefined}>
              {item.label}
              {item.active ? <motion.span layoutId="nav-underline" className="navline" transition={{ type: "spring", bounce: 0.15, visualDuration: 0.35 }} /> : null}
            </Link>
          ))}
        </nav>
        <Languages label={m.nav.language} languages={languages} />
      </div>
    </header>
  );
}
