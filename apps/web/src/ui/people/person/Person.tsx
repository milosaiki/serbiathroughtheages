import Link from "next/link";
import type { Dynasty, ImageVM, Tone } from "@/types/history";
import Medallion from "@/ui/medallion/Medallion";
import Portrait from "@/ui/portrait/Portrait";
import Credit from "@/ui/credit/Credit";
import Icon from "@/ui/icon/Icon";
import { type Locale, localePath } from "@/services/i18n/locales";
import { format, getMessages } from "@/services/i18n/messages";

export type RelationItem = { kind: "person"; id: string; label: string } | { kind: "text"; label: string };
export type PersonDetailVM = {
  id: string;
  name: string;
  nameCyr: string;
  title: string;
  reign: string;
  life: string;
  dynasty: Dynasty;
  dynastyLabel: string;
  /** Commons portrait; null → the initials medallion. */
  portrait: ImageVM | null;
  bio: string;
  facts: string[];
  relations: { label: string; items: RelationItem[] }[];
  tree: { id: string; label: string } | null;
  battles: { id: string; year: number; name: string; role: "fought" | "rule"; tone: Tone; result: string }[];
};

type PersonProps = {
  locale: Locale;
  person: PersonDetailVM;
  onOpenPerson?: (id: string) => void;
  onNavigate?: () => void;
};

function Stat({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <div style={{ padding: "12px 12px 12px", paddingLeft: first ? 0 : 12, borderLeft: first ? 0 : "1px solid var(--line)" }}>
      <dt className="mono" style={{ fontSize: 11.5, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--dim)" }}>{label}</dt>
      <dd className="mono" style={{ margin: "5px 0 0", fontSize: 14 }}>{value}</dd>
    </div>
  );
}

function Relation({ locale, item, onOpenPerson, onNavigate }: { locale: Locale; item: RelationItem; onOpenPerson?: (id: string) => void; onNavigate?: () => void }) {
  if (item.kind === "text") {
    return <span style={{ display: "inline-flex", alignItems: "center", minHeight: 36, fontSize: 14, color: "var(--body)" }}>{item.label}</span>;
  }
  if (onOpenPerson) {
    return <button type="button" className="figlink" onClick={() => onOpenPerson(item.id)}>{item.label}</button>;
  }
  return <Link className="figlink" href={localePath(locale, `/people/${item.id}`)} onClick={onNavigate} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>{item.label}</Link>;
}

export default function Person({ locale, person: p, onOpenPerson, onNavigate }: PersonProps) {
  const m = getMessages(locale).person;
  return (
    <article>
      <div className="media-scope">
        <div style={{ display: "flex", gap: 22, alignItems: p.portrait ? "flex-end" : "center" }}>
          {p.portrait ? <Portrait image={p.portrait} nameCyr={p.nameCyr} dynasty={p.dynasty} /> : <Medallion nameCyr={p.nameCyr} dynasty={p.dynasty} size={96} />}
          <div style={{ minWidth: 0 }}>
            <div className="disp" lang="sr-Cyrl" style={{ fontSize: 16, letterSpacing: ".06em", color: "var(--gold)" }}>{p.nameCyr}</div>
            <h2 className="disp" style={{ fontSize: 36, lineHeight: 1.04, margin: "4px 0 0" }}>{p.name}</h2>
            <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>{p.title}</div>
          </div>
        </div>
        {p.portrait ? <Credit credit={p.portrait.credit} style={{ marginTop: 12 }} /> : null}
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", margin: "28px 0 0", borderTop: "1px solid color-mix(in srgb, var(--gold) 40%, transparent)", borderBottom: "1px solid var(--line)" }}>
        <Stat label={m.reign} value={p.reign} first />
        <Stat label={m.lived} value={p.life} />
        <Stat label={m.house} value={p.dynastyLabel} />
      </dl>
      <p style={{ fontSize: 16, lineHeight: 1.75, color: "var(--body)", margin: "24px 0 0" }}>{p.bio}</p>
      {p.facts.length > 0 ? (
        <ul style={{ margin: "18px 0 0", padding: 0, listStyle: "none" }}>
          {p.facts.map((f) => (
            <li key={f} style={{ display: "flex", gap: 12, padding: "8px 0", fontSize: 14.5, lineHeight: 1.55, color: "var(--body)" }}>
              <span aria-hidden="true" style={{ width: 6, height: 6, transform: "rotate(45deg)", background: "var(--gold-deep)", marginTop: 8, flex: "0 0 auto" }} />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="eyebrow" style={{ margin: "32px 0 10px" }}>{m.family}</div>
      {p.relations.length === 0 ? <p style={{ fontSize: 14, color: "var(--dim)", margin: 0 }}>{m.noFamily}</p> : null}
      {p.relations.map((r) => (
        <div key={r.label} style={{ display: "grid", gridTemplateColumns: "110px minmax(0, 1fr)", gap: 12, alignItems: "baseline", padding: "8px 0", borderTop: "1px solid var(--line-soft)" }}>
          <span className="mono" style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--dim)" }}>{r.label}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
            {r.items.map((item) => <Relation key={item.label} locale={locale} item={item} onOpenPerson={onOpenPerson} onNavigate={onNavigate} />)}
          </div>
        </div>
      ))}
      {p.tree ? <Link className="ctl" href={localePath(locale, `/dynasties/${p.tree.id}`)} onClick={onNavigate} style={{ marginTop: 18 }}>{format(m.openTree, { label: p.tree.label })}<Icon name="arrow-right" size={15} /></Link> : null}
      <div className="eyebrow" style={{ margin: "34px 0 6px" }}>{format(m.battles, { n: p.battles.length })}</div>
      {p.battles.length === 0 ? <p style={{ fontSize: 14, color: "var(--dim)", margin: "6px 0 0" }}>{m.noBattles}</p> : null}
      <div>
        {p.battles.map((b) => (
          <Link key={b.id} href={localePath(locale, `/battles/${b.id}`)} className="brow" onClick={onNavigate}>
            <span className="yr">{b.year}</span>
            <span style={{ minWidth: 0 }}>
              <span className="bn" style={{ display: "block" }}>{b.name}</span>
              <span className={`tag ${b.role === "fought" ? "r-fought" : "r-rule"}`} style={{ marginTop: 6 }}>{b.role === "fought" ? m.foughtIn : m.underRule}</span>
            </span>
            <span className={`tag t-${b.tone}`}>{b.result}</span>
          </Link>
        ))}
      </div>
      <p style={{ fontSize: 12.5, color: "var(--dim)", margin: "16px 0 0", lineHeight: 1.55 }}>{m.legend}</p>
    </article>
  );
}

Person.NotFound = function NotFound({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const m = getMessages(locale);
  return (
    <div role="alert" style={{ padding: 8 }}>
      <p className="disp" style={{ fontSize: 24, margin: 0 }}>{m.person.notFound}</p>
      <button type="button" className="ctl" style={{ marginTop: 16 }} onClick={onClose}>{m.common.close}</button>
    </div>
  );
};
