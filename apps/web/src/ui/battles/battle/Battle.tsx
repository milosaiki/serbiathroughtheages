import Link from "next/link";
import * as motion from "motion/react-client";
import geo from "@/data/geo.json";
import type { Tone } from "@/types/history";
import Icon from "@/ui/icon/Icon";
import { type Locale, localePath } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

export type BattleSectionKey = "background" | "course" | "aftermath";

export type BattleDetailVM = {
  id: string;
  name: string;
  dateLabel: string;
  place: string;
  tone: Tone;
  result: string;
  serbianSide: string;
  opponent: string;
  summary: string;
  sections: { key: BattleSectionKey; text: string }[];
  facts: string[];
  eraLabel: string;
  map: { x: number; y: number; border: string; cities: { id: string; name: string; x: number; y: number }[] } | null;
  sameReign: { id: string; year: number; name: string; tone: Tone; result: string }[];
  prevId: string;
  nextId: string;
};

type BattleProps = { locale: Locale; battle: BattleDetailVM; rulerSlot: React.ReactNode; peopleSlot: React.ReactNode };

const EASE = [0.2, 0.7, 0.2, 1] as const;

function Field({ label, children, first }: { label: string; children: React.ReactNode; first?: boolean }) {
  return (
    <div style={{ padding: "14px 16px", paddingLeft: first ? 0 : 16, borderLeft: first ? 0 : "1px solid var(--line)" }}>
      <dt className="mono" style={{ fontSize: 11.5, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--dim)" }}>{label}</dt>
      <dd style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.45 }}>{children}</dd>
    </div>
  );
}

function MiniMap({ map }: { map: NonNullable<BattleDetailVM["map"]> }) {
  return (
    <div style={{ position: "relative", width: "100%", aspectRatio: "608 / 457.6", overflow: "hidden", boxShadow: "0 0 0 1px color-mix(in srgb, var(--gold) 35%, transparent)" }}>
      <motion.div initial={{ scale: 1 }} animate={{ scale: 1.8 }} transition={{ duration: 1.2, delay: 0.2, ease: EASE }} style={{ position: "absolute", inset: 0, transformOrigin: `${map.x}% ${map.y}%` }}>
        <img src="/relief.jpg" srcSet="/relief-1216.webp 1216w, /relief-2432.webp 2432w" sizes="(max-width: 1100px) 180vw, 1300px" alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", filter: "var(--relief-filter)" }} />
        <svg viewBox="0 0 608 457.6" preserveAspectRatio="none" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <defs><clipPath id="landclip-mini"><path d={geo.land} /></clipPath></defs>
          <path d={geo.riv2} fill="none" stroke="#8DC0EA" strokeWidth=".9" opacity=".9" />
          <path d={geo.riv1} fill="none" stroke="#9CCDF2" strokeWidth="1.5" />
          <polygon points={map.border} clipPath="url(#landclip-mini)" fillOpacity=".4" strokeWidth="1.1" style={{ fill: "var(--terr)", stroke: "var(--terr-line)" }} />
        </svg>
        {map.cities.map((c) => (
          <div key={c.id} className="city" style={{ left: `${c.x}%`, top: `${c.y}%` }}><span className="dot" />{c.name}</div>
        ))}
      </motion.div>
      <div className="mk" style={{ left: `${map.x}%`, top: `${map.y}%` }} aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="m5 5 14 14M19 5 5 19" /></svg>
      </div>
    </div>
  );
}

export default function Battle({ locale, battle: b, rulerSlot, peopleSlot }: BattleProps) {
  const m = getMessages(locale).battle;
  return (
    <div>
      <div style={{ position: "sticky", top: 0, zIndex: 3, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "12px var(--gutter)", background: "color-mix(in srgb, var(--bg) 94%, transparent)", borderBottom: "1px solid var(--line)" }}>
        <Link className="ctl" href={localePath(locale, `/?focus=${b.id}`)}><Icon name="arrow-left" size={15} />{m.backToMap}</Link>
        <span className="mono" style={{ fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--dim)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.eraLabel}</span>
        <div style={{ display: "flex", gap: 8 }}>
          <Link className="ctl" href={localePath(locale, `/battles/${b.prevId}`)} aria-label={m.earlier}><Icon name="arrow-left" /></Link>
          <Link className="ctl" href={localePath(locale, `/battles/${b.nextId}`)} aria-label={m.later}><Icon name="arrow-right" /></Link>
        </div>
      </div>
      <div style={{ maxWidth: 1360, margin: "0 auto", padding: "48px var(--gutter) 96px" }}>
        <div className="eyebrow">{b.dateLabel}</div>
        <h1 className="disp" style={{ fontSize: "clamp(48px, 7vw, 108px)", lineHeight: 0.94, margin: "18px 0 0", maxWidth: 1100 }}>{b.name}</h1>
        <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", margin: "36px 0 0", borderTop: "1px solid color-mix(in srgb, var(--gold) 45%, transparent)", borderBottom: "1px solid var(--line)" }}>
          <Field label={m.place} first>{b.place}</Field>
          <Field label={m.outcome}><span className={`tag t-${b.tone}`}>{b.result}</span></Field>
          <Field label={m.serbianSide}>{b.serbianSide}</Field>
          <Field label={m.opponent}>{b.opponent}</Field>
        </dl>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 48, alignItems: "flex-start", marginTop: 40 }}>
          <div style={{ flex: "999 1 600px", minWidth: 0 }}>
            {b.map ? <MiniMap map={b.map} /> : <p className="muted" style={{ fontSize: 14 }}>{m.outsideMap}</p>}
            <div style={{ marginTop: 32, maxWidth: 760 }}>
              <div className="eyebrow">{m.whatHappened}</div>
              <p className="disp" style={{ fontSize: "clamp(22px, 2.2vw, 28px)", lineHeight: 1.45, margin: "14px 0 0" }}>{b.summary}</p>
            </div>
            {b.sections.map((s) => (
              <section key={s.key} style={{ marginTop: 32, maxWidth: 760 }}>
                <h2 className="eyebrow" style={{ margin: 0 }}>{m[s.key]}</h2>
                <p style={{ fontSize: 16, lineHeight: 1.75, color: "var(--body)", margin: "12px 0 0" }}>{s.text}</p>
              </section>
            ))}
          </div>
          <aside style={{ flex: "1 1 340px", minWidth: 0, display: "flex", flexDirection: "column", gap: 36 }}>
            {b.facts.length > 0 ? (
              <section>
                <h2 className="eyebrow" style={{ margin: "0 0 8px" }}>{m.keyFacts}</h2>
                <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                  {b.facts.map((f) => (
                    <li key={f} style={{ display: "flex", gap: 12, padding: "8px 0", fontSize: 14.5, lineHeight: 1.55, color: "var(--body)" }}>
                      <span aria-hidden="true" style={{ width: 6, height: 6, transform: "rotate(45deg)", background: "var(--gold-deep)", marginTop: 8, flex: "0 0 auto" }} />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {rulerSlot ? <section><div className="eyebrow" style={{ marginBottom: 8 }}>{m.ruler}</div>{rulerSlot}</section> : null}
            {peopleSlot ? <section><div className="eyebrow" style={{ marginBottom: 8 }}>{m.tookPart}</div>{peopleSlot}</section> : null}
            {b.sameReign.length > 0 ? (
              <section>
                <div className="eyebrow" style={{ marginBottom: 8 }}>{m.sameReign}</div>
                {b.sameReign.map((o) => (
                  <Link key={o.id} className="brow" href={localePath(locale, `/battles/${o.id}`)}><span className="yr">{o.year}</span><span className="bn">{o.name}</span><span className={`tag t-${o.tone}`}>{o.result}</span></Link>
                ))}
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}
