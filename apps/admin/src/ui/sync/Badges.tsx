import type { SourceKind, SuggestionOrigin, SuggestionStatus, SyncRunStatus, WikiLinkMethod } from "@srb/contracts";
import styles from "@/ui/sync/Badges.module.css";

// Status is always spelled out; colour only reinforces it.

export function RunStatusBadge({ status, label }: { status: SyncRunStatus; label: string }) {
  return (
    <span className={`${styles.badge} ${styles[status]}`}>
      <span className={styles.dot} aria-hidden="true" />
      {label}
    </span>
  );
}

export function SuggestionStatusBadge({ status, label }: { status: SuggestionStatus; label: string }) {
  return <span className={`${styles.badge} ${styles[status] ?? ""}`}>{label}</span>;
}

const ORIGIN_TITLES: Record<SuggestionOrigin, string> = {
  wikidata: "A fact from Wikidata or Wikipedia metadata",
  llm: "Drafted by Claude from the article text. Check it against the source.",
};

export function OriginBadge({ origin, label }: { origin: SuggestionOrigin; label: string }) {
  return (
    <span className={`${styles.badge} ${styles[origin]}`} title={ORIGIN_TITLES[origin]}>
      {label}
    </span>
  );
}

export function MethodBadge({ method, label }: { method: WikiLinkMethod; label: string }) {
  return (
    <span className={`${styles.badge} ${styles.method}`} data-method={method}>
      {label}
    </span>
  );
}

const SOURCE_KIND_TITLES: Record<SourceKind, string> = {
  wikipedia: "An English Wikipedia article, read through MediaWiki",
  web: "Any other website, read for text only",
};

export function SourceKindBadge({ kind, label }: { kind: SourceKind; label: string }) {
  return (
    <span className={`${styles.badge} ${styles.source}`} data-kind={kind} title={SOURCE_KIND_TITLES[kind]}>
      {label}
    </span>
  );
}
