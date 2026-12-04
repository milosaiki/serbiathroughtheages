import Step, { type StepVM } from "./step/Step";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

type StepsProps = { locale: Locale; steps: StepVM[]; onOpenPerson: (id: string) => void };

export default function Steps({ locale, steps, onOpenPerson }: StepsProps) {
  const m = getMessages(locale).intro;
  return (
    <div style={{ minWidth: 0, paddingBottom: "45vh" }}>
      <div style={{ padding: "24px 0 40px" }}>
        <div className="eyebrow">{m.eyebrow}</div>
        <div className="rule" style={{ margin: "14px 0 0", maxWidth: 220 }} />
        <h1 className="disp" style={{ fontSize: "clamp(44px, 5.6vw, 84px)", lineHeight: 0.95, margin: "18px 0 20px" }}>
          {m.from} <span style={{ color: "var(--gold)" }}>{m.raska}</span>
          <br />
          {m.to} <span style={{ color: "var(--gold-deep)" }}>{m.republic}</span>
        </h1>
        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, color: "var(--body)", maxWidth: 460 }}>{m.body}</p>
        <div className="mono" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 28, fontSize: 12, letterSpacing: ".16em", textTransform: "uppercase", color: "var(--gold)" }}>
          <svg className="bob" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 4v16M6 14l6 6 6-6" /></svg>
          {m.scroll}
        </div>
      </div>
      {steps.map((s) => (
        <Step key={s.index} locale={locale} step={s} onOpenPerson={onOpenPerson} />
      ))}
    </div>
  );
}
