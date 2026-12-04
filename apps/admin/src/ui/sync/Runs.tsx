import type { ReactNode } from "react";
import Link from "next/link";
import type { RunRow } from "@/types/sync";
import Notice from "@/ui/form/Notice";
import { RunStatusBadge } from "@/ui/sync/Badges";
import RunScope from "@/ui/sync/RunScope";
import controls from "@/ui/form/controls.module.css";
import table from "@/ui/resources/Resources.module.css";
import styles from "@/ui/sync/Sync.module.css";

type RunsProps = {
  rows: RunRow[];
  /** "Sync now" island. */
  action: ReactNode;
  /** Live-refresh island, shown while a run is running. */
  live: ReactNode;
};

export const AI_SKIPPED = "AI step skipped (no API key)";

export function Warnings({ warnings, open }: { warnings: string[]; open?: boolean }) {
  if (warnings.length === 0) {
    return null;
  }

  return (
    <details className={styles.warnings} open={open}>
      <summary>{warnings.length === 1 ? "1 warning" : `${warnings.length} warnings`}</summary>
      <ul className={styles.warningList}>
        {warnings.map((warning, index) => (
          <li key={index}>{warning}</li>
        ))}
      </ul>
    </details>
  );
}

function StatusCell({ row }: { row: RunRow }) {
  return (
    <div className={styles.stack}>
      <RunStatusBadge status={row.status} label={row.statusLabel} />
      {row.error ? <span className={styles.errorText}>{row.error}</span> : null}
      <Warnings warnings={row.warnings} />
    </div>
  );
}

function LlmCell({ row }: { row: RunRow }) {
  if (!row.llmEnabled) {
    return <span className={styles.note}>{AI_SKIPPED}</span>;
  }

  return <>{row.llm}</>;
}

const NUMBER = table.number;

function Row({ row }: { row: RunRow }) {
  return (
    <tr>
      <td data-label="Status">
        <StatusCell row={row} />
      </td>
      <td data-label="Started">
        <Link href={row.href} className={table.primary}>
          <time dateTime={row.startedIso}>{row.startedAt}</time>
        </Link>
      </td>
      <td data-label="Scope">
        <RunScope scope={row.scope} />
      </td>
      <td data-label="Trigger">
        <div className={styles.stack}>
          <span>{row.trigger}</span>
          <span className={styles.sub}>{row.triggeredBy}</span>
        </div>
      </td>
      <td data-label="Duration" className={NUMBER}>
        {row.duration}
      </td>
      <td data-label="Matched" className={NUMBER}>
        {row.matched}
      </td>
      <td data-label="Images" className={NUMBER}>
        {row.images}
      </td>
      <td data-label="Suggestions" className={NUMBER}>
        {row.suggestions}
      </td>
      <td data-label="Claude">
        <LlmCell row={row} />
      </td>
      <td data-label="Cost" className={NUMBER}>
        {row.cost}
      </td>
    </tr>
  );
}

const HEADERS: Array<[string, boolean]> = [
  ["Status", false],
  ["Started", false],
  ["Scope", false],
  ["Trigger", false],
  ["Duration", true],
  ["Matched", true],
  ["Images", true],
  ["Suggestions", true],
  ["Claude calls / cached", false],
  ["Cost", true],
];

export default function Runs({ rows, action, live }: RunsProps) {
  return (
    <div className={styles.runs}>
      <div className={styles.toolbar}>
        {action}
        {live}
      </div>
      <div className={table.tableWrap}>
        <table className={table.table}>
          <caption className="visually-hidden">Sync runs, newest first</caption>
          <thead>
            <tr>
              {HEADERS.map(([label, numeric]) => (
                <th key={label} scope="col" className={numeric ? NUMBER : undefined}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

Runs.Loading = function RunsLoading() {
  return (
    <div className={styles.runs} aria-busy="true" aria-label="Loading sync runs">
      <span className={`${styles.skeleton} ${styles.skeletonButton}`} />
      <div className={table.tableWrap}>
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={`${styles.skeleton} ${styles.skeletonRow}`} />
        ))}
      </div>
    </div>
  );
};

Runs.Empty = function RunsEmpty({ action }: { action: ReactNode }) {
  return (
    <div className={styles.empty}>
      <h2 className={styles.emptyTitle}>No sync runs yet</h2>
      <p>The scheduled run goes out on the 1st of each month at 03:00 UTC. Start one now to link records, attach images and fill the review queue.</p>
      {action}
    </div>
  );
};

Runs.Error = function RunsError({ message, retryHref }: { message: string; retryHref: string }) {
  return (
    <Notice
      tone="error"
      title="Couldn't load sync runs."
      actions={
        <a href={retryHref} className={controls.button}>
          Try again
        </a>
      }
    >
      {message}
    </Notice>
  );
};

Runs.Unavailable = function RunsUnavailable({ message }: { message: string }) {
  return (
    <Notice tone="info" title="Not available yet.">
      {message}
    </Notice>
  );
};
