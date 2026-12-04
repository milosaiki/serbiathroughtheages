import type { FormEventHandler, ReactNode } from "react";
import Link from "next/link";
import type { ActionState, EntityRunView } from "@/types/sync";
import { RunStatusBadge } from "@/ui/sync/Badges";
import { Warnings } from "@/ui/sync/Runs";
import controls from "@/ui/form/controls.module.css";
import sync from "@/ui/sync/Sync.module.css";
import styles from "@/ui/wiki/WikiPanel.module.css";

type EntitySyncProps = {
  singular: string;
  run: EntityRunView | null;
  state: ActionState;
  pending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  queueHref: string;
  /** Live-refresh island, shown while the run is going. */
  live: ReactNode;
};

export const TEXT_SKIPPED = "Text extraction skipped (no API key)";

function buttonLabel(singular: string, pending: boolean, running: boolean): string {
  if (pending) {
    return "Starting…";
  }

  return running ? "Sync running…" : `Sync this ${singular}`;
}

function Counts({ run }: { run: EntityRunView }) {
  return (
    <dl className={sync.facts}>
      {run.counts.map((count) => (
        <div key={count.label} className={sync.fact}>
          <dt>{count.label}</dt>
          <dd>{count.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Finished({ run, queueHref }: { run: EntityRunView; queueHref: string }) {
  return (
    <>
      <Counts run={run} />
      {run.llmSkipped ? <p className={sync.note}>{TEXT_SKIPPED}</p> : null}
      {run.error ? <p className={sync.errorText}>{run.error}</p> : null}
      <Warnings warnings={run.warnings} />
      <div className={styles.buttons}>
        <Link href={queueHref} className={controls.button}>
          Review suggestions
        </Link>
        <Link href={run.href} className={`${controls.button} ${controls.ghost}`}>
          Run details
        </Link>
      </div>
    </>
  );
}

function LastRun({ run, queueHref }: { run: EntityRunView; queueHref: string }) {
  return (
    <div className={styles.run}>
      <div className={styles.runHead}>
        <RunStatusBadge status={run.status} label={run.statusLabel} />
        <time className={styles.muted} dateTime={run.whenIso}>
          {run.when}
        </time>
      </div>
      {run.running ? null : <Finished run={run} queueHref={queueHref} />}
    </div>
  );
}

/** "Sync this {singular}": per-record run, then the latest run's outcome. */
export default function EntitySync({ singular, run, state, pending, onSubmit, queueHref, live }: EntitySyncProps) {
  const running = run?.running ?? false;

  return (
    <div className={styles.section}>
      <h3 className={styles.subtitle}>Sync</h3>
      <p className={styles.muted}>
        Reads the Wikipedia link and the other sources for this {singular} only. Exact links and images attach automatically; everything else waits in the review queue.
      </p>
      <form className={styles.syncForm} onSubmit={onSubmit} aria-busy={pending}>
        <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={pending || running}>
          {buttonLabel(singular, pending, running)}
        </button>
        {live}
      </form>
      {state.status === "error" ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      {/* Always mounted, so screen readers announce the change from running to finished. */}
      <p className={styles.runSummary} role="status">
        {run ? run.summary : `This ${singular} hasn't been synced on its own yet.`}
      </p>
      {run ? <LastRun run={run} queueHref={queueHref} /> : null}
    </div>
  );
}
