import Link from "next/link";
import * as motion from "motion/react-client";
import type { Dynasty, EraEvent, ImageVM, Tone } from "@/types/history";
import Medallion from "@/ui/medallion/Medallion";
import Emblem from "@/ui/emblem/Emblem";
import Credit from "@/ui/credit/Credit";
import Icon from "@/ui/icon/Icon";
import type { EmblemKind } from "@/services/history/tone";
import { type Locale, localePath } from "@/services/i18n/locales";
import { format, getMessages, plural } from "@/services/i18n/messages";

export type StepEraVM = { numeral: string; yearsLabel: string; name: string; summary: string; events: EraEvent[]; emblem: EmblemKind; realm: string; arms: ImageVM | null };
export type StepVM = {
  index: number;
  number: string;
  years: string;
  active: boolean;
  era: StepEraVM | null;
  ruler: { id: string; name: string; nameCyr: string; dynasty: Dynasty; title: string; image: ImageVM | null } | null;
  title: string;
  text: string;
  battles: { id: string; year: number; name: string; tone: Tone; result: string }[];
  figures: { id: string; name: string }[];
};

type StepProps = { locale: Locale; step: StepVM; onOpenPerson: (id: string) => void };

function EraIntro({ locale, era }: { locale: Locale; era: StepEraVM }) {
  return (
    <div className="media-scope" style={{ padding: "88px 0 28px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <motion.span className="era-emblem" initial={{ opacity: 0, scale: 0.85 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: "-20% 0px" }} transition={{ type: "spring", bounce: 0.25, visualDuration: 0.6 }}>
          <Emblem kind={era.emblem} image={era.arms} size={72} title={era.realm} />
        </motion.span>
        <div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
            <span className="eyebrow">{format(getMessages(locale).step.era, { n: era.numeral })}</span>
            <span className="mono" style={{ fontSize: 13, color: "var(--dim)" }}>{era.yearsLabel}</span>
          </div>
          <div className="mono" style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>{era.realm}</div>
        </div>
      </div>
      {era.arms ? <Credit credit={era.arms.credit} style={{ marginTop: 12 }} /> : null}
      <div className="rule" style={{ margin: "18px 0 18px" }} />
      <h2 className="disp" style={{ fontSize: "clamp(34px, 3.8vw, 50px)", lineHeight: 1.02, margin: "0 0 14px" }}>{era.name}</h2>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: "var(--body)" }}>{era.summary}</p>
      <ol style={{ listStyle: "none", margin: "22px 0 0", padding: 0 }}>
        {era.events.map((ev) => (
          <li key={ev.year + ev.text} style={{ display: "grid", gridTemplateColumns: "72px minmax(0, 1fr)", gap: 12, padding: "9px 0", borderTop: "1px solid var(--line)" }}>
            <span className="mono" style={{ fontSize: 14, fontWeight: 600, color: "var(--gold)" }}>{ev.year}</span>
            <span style={{ fontSize: 14, lineHeight: 1.5, color: "var(--body)" }}>{ev.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function battlesHeading(locale: Locale, count: number): string {
  const m = getMessages(locale).step;
  return count === 0 ? m.battles : plural(locale, m.battlesCount, count);
}

export default function Step({ locale, step, onOpenPerson }: StepProps) {
  const m = getMessages(locale).step;
  return (
    <>
      {step.era ? <EraIntro locale={locale} era={step.era} /> : null}
      <article className="step" data-step={step.index} aria-current={step.active ? "step" : undefined}>
        <span className="step-bar" aria-hidden="true" />
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <span className="mono" style={{ fontSize: 12, letterSpacing: ".12em", color: "var(--dim)" }}>{step.number}</span>
          <span className="mono" style={{ fontSize: 14, fontWeight: 600, color: "var(--gold)" }}>{step.years}</span>
        </div>
        {step.ruler ? (
          <div className="media-scope">
            <button type="button" className="who" onClick={() => onOpenPerson(step.ruler!.id)} style={{ marginTop: 10 }}>
              <Medallion nameCyr={step.ruler.nameCyr} dynasty={step.ruler.dynasty} size={64} image={step.ruler.image} />
              <span style={{ minWidth: 0 }}>
                <span className="disp nm" style={{ display: "block", fontSize: "clamp(28px, 2.8vw, 36px)", lineHeight: 1.05 }}>{step.ruler.name}</span>
                <span className="muted" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, marginTop: 6 }}>{step.ruler.title}<span style={{ display: "inline-flex", color: "var(--gold)" }}><Icon name="arrow-right" size={14} /></span></span>
              </span>
            </button>
            {step.ruler.image ? <Credit credit={step.ruler.image.credit} style={{ marginTop: 8 }} /> : null}
          </div>
        ) : (
          <h3 className="disp" style={{ fontSize: "clamp(28px, 2.8vw, 36px)", lineHeight: 1.05, margin: "12px 0 0" }}>{step.title}</h3>
        )}
        <p style={{ fontSize: 15, lineHeight: 1.7, color: "var(--body)", margin: "16px 0 0" }}>{step.text}</p>
        <div className="eyebrow" style={{ margin: "26px 0 6px", color: "var(--muted)" }}>
          {battlesHeading(locale, step.battles.length)}
        </div>
        {step.battles.length === 0 ? <p style={{ fontSize: 14, color: "var(--dim)", margin: "6px 0 0" }}>{m.noBattles}</p> : null}
        <div>
          {step.battles.map((b) => (
            <Link key={b.id} href={localePath(locale, `/battles/${b.id}`)} className="brow">
              <span className="yr">{b.year}</span>
              <span className="bn">{b.name}</span>
              <span className={`tag t-${b.tone}`}>{b.result}</span>
            </Link>
          ))}
        </div>
        {step.figures.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", marginTop: 20 }}>
            <span className="eyebrow" style={{ color: "var(--dim)" }}>{m.also}</span>
            {step.figures.map((f) => (
              <button key={f.id} type="button" className="figlink" onClick={() => onOpenPerson(f.id)}>{f.name}</button>
            ))}
          </div>
        ) : null}
      </article>
    </>
  );
}
