import Link from "next/link";
import type { ImageVM } from "@/types/history";
import Emblem from "@/ui/emblem/Emblem";
import Credit from "@/ui/credit/Credit";
import { type Locale, localePath } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";

export type DynastyVM = {
  id: string;
  name: string;
  note: string;
  /** The house's Commons coat of arms; null → none shown. */
  arms: ImageVM | null;
  tabs: { id: string; label: string; span: string; active: boolean }[];
  generations: { key: string; groups: { from: string; people: string[] }[] }[];
};

/** The family tree's scroller; the page centres it on the founder when it overflows. */
export const TREE_ID = "dynasty-tree";

type DynastyProps = { locale: Locale; dynasty: DynastyVM; renderPerson: (id: string) => React.ReactNode };

export default function Dynasty({ locale, dynasty: d, renderPerson }: DynastyProps) {
  const m = getMessages(locale).dynasty;
  return (
    <div className="page" style={{ paddingTop: 48 }}>
      <div className="eyebrow">{m.eyebrow}</div>
      <div className="rule" style={{ margin: "14px 0 20px", maxWidth: 560 }} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "20px 40px" }}>
        <div className="media-scope" style={{ maxWidth: 760 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px 24px" }}>
            {d.arms ? (
              <span className="era-emblem media-optional">
                <Emblem image={d.arms} size={96} title={d.arms.alt} eager />
              </span>
            ) : null}
            <h1 className="disp" style={{ fontSize: "clamp(40px, 5vw, 72px)", lineHeight: 0.98, margin: 0, minWidth: 0 }}>{d.name}</h1>
          </div>
          <p style={{ margin: "16px 0 0", fontSize: 16, lineHeight: 1.65, color: "var(--body)" }}>{d.note}</p>
          {d.arms ? <Credit credit={d.arms.credit} /> : null}
        </div>
        <nav aria-label={m.tabsAria} className="hscroll" style={{ display: "flex", gap: 22, maxWidth: "100%" }}>
          {d.tabs.map((t) => (
            <Link key={t.id} href={localePath(locale, `/dynasties/${t.id}`)} className="chipx" aria-current={t.active ? "true" : undefined}>
              {t.label}&nbsp;<span style={{ color: "var(--dim)", fontSize: 12 }}>{t.span}</span>
            </Link>
          ))}
        </nav>
      </div>
      <div id={TREE_ID} className="hscroll" style={{ marginTop: 40, padding: "36px 8px 24px", borderTop: "1px solid var(--line)" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: "max-content", margin: "0 auto" }}>
          {d.generations.map((g, gi) => (
            <div key={g.key} className="gen" style={{ "--i": gi } as React.CSSProperties}>
              {gi > 0 ? <div aria-hidden="true" style={{ width: 1, height: 34, background: "linear-gradient(color-mix(in srgb, var(--gold) 15%, transparent), var(--gold))" }} /> : null}
              <div style={{ display: "flex", gap: 28, justifyContent: "center", alignItems: "flex-start" }}>
                {g.groups.map((grp) => (
                  <div key={grp.from + grp.people.join()} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "10px 14px 6px", borderTop: "1px solid color-mix(in srgb, var(--gold) 50%, transparent)" }}>
                    <div className="mono" style={{ fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--dim)", marginBottom: 4 }}>{grp.from}</div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {grp.people.map((id) => <div key={id}>{renderPerson(id)}</div>)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
