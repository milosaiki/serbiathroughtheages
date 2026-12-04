import Link from "next/link";
import * as motion from "motion/react-client";
import type { Tone } from "@/types/history";
import { type Locale, localePath } from "@/services/i18n/locales";
import { format, getMessages } from "@/services/i18n/messages";

export type BattleRowVM = { id: string; year: number; name: string; place: string; eraShort: string; tone: Tone; result: string };
export type BattleFilterVM = { id: string; label: string; active: boolean };

type BattlesProps = { locale: Locale; title: string; rows: BattleRowVM[]; filters: BattleFilterVM[]; filterKey: string; animateRows: boolean; onFilter: (id: string) => void };

export default function Battles({ locale, title, rows, filters, filterKey, animateRows, onFilter }: BattlesProps) {
  const m = getMessages(locale).battles;
  return (
    <div className="page" style={{ paddingTop: 48 }}>
      <div className="eyebrow">{format(m.eyebrow, { n: rows.length })}</div>
      <div className="rule" style={{ margin: "14px 0 20px", maxWidth: 560 }} />
      <h1 className="disp" style={{ fontSize: "clamp(40px, 5vw, 72px)", lineHeight: 0.98, margin: 0 }}>{title}</h1>
      <div className="hscroll" role="group" aria-label={m.filterAria} style={{ display: "flex", gap: 22, margin: "28px 0 10px", paddingBottom: 4 }}>
        {filters.map((f) => (
          <button key={f.id} type="button" className="chipx" aria-pressed={f.active} onClick={() => onFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {rows.length === 0 ? <Battles.Empty text={m.empty} /> : null}
      <div key={filterKey} style={{ borderBottom: "1px solid var(--line)" }}>
        {rows.map((b, i) => (
          <motion.div key={b.id} initial={animateRows ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: Math.min(i, 10) * 0.025 }}>
            <Link href={localePath(locale, `/battles/${b.id}`)} className="brow brow-lg">
              <span className="mono yr">{b.year}</span>
              <span style={{ minWidth: 0 }}>
                <span className="disp" style={{ display: "block", fontSize: 22, lineHeight: 1.15 }}>{b.name}</span>
                <span className="mono" style={{ display: "block", fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--dim)", marginTop: 5 }}>{b.place} · {b.eraShort}</span>
              </span>
              <span className={`tag t-${b.tone}`}>{b.result}</span>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

Battles.Empty = function Empty({ text }: { text: string }) {
  return <p style={{ color: "var(--dim)", fontSize: 15, padding: "24px 0" }}>{text}</p>;
};
