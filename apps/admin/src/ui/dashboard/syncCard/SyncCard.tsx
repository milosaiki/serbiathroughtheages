import type { ReactNode } from "react";
import Link from "next/link";
import type { RunRow } from "@/types/sync";
import { RunStatusBadge } from "@/ui/sync/Badges";
import RunScope from "@/ui/sync/RunScope";
import styles from "@/ui/dashboard/Dashboard.module.css";

type SyncCardProps = { lastRun: RunRow | null; pendingTotal: number; action: ReactNode };

function LastRun({ run }: { run: RunRow | null }) {
  if (!run) {
    return <p className={styles.description}>No run yet. The schedule runs on the 1st of each month at 03:00 UTC.</p>;
  }

  // A per-record run started from an edit page can be the newest one: name what it covered so it
  // isn't read as the monthly full run.
  return (
    <>
      <p className={styles.syncLine}>
        <span className={styles.syncLabel}>Last run</span>
        <RunStatusBadge status={run.status} label={run.statusLabel} />
        <Link href={run.href}>
          <time dateTime={run.startedIso}>{run.startedAt}</time>
        </Link>
      </p>
      <p className={styles.syncLine}>
        <span className={styles.syncLabel}>Scope</span>
        <RunScope scope={run.scope} />
      </p>
    </>
  );
}

function pendingText(count: number): string {
  if (count === 0) {
    return "Nothing to review";
  }

  return count === 1 ? "1 suggestion to review" : `${count} suggestions to review`;
}

/** Dashboard summary of the Wikipedia sync: last run, pending count and "Sync now". */
export default function SyncCard({ lastRun, pendingTotal, action }: SyncCardProps) {
  return (
    <section className={styles.sync} aria-labelledby="sync-card-title">
      <div className={styles.syncBody}>
        <h2 id="sync-card-title" className={styles.siteTitle}>
          Wikipedia sync
        </h2>
        <LastRun run={lastRun} />
        <p className={styles.syncLine}>
          <span className={styles.syncLabel}>Queue</span>
          <Link href="/suggestions">{pendingText(pendingTotal)}</Link>
        </p>
      </div>
      {action}
    </section>
  );
}

SyncCard.Unavailable = function SyncCardUnavailable({ message }: { message: string }) {
  return (
    <section className={styles.sync} aria-labelledby="sync-card-title">
      <div className={styles.syncBody}>
        <h2 id="sync-card-title" className={styles.siteTitle}>
          Wikipedia sync
        </h2>
        <p className={styles.description}>{message}</p>
      </div>
    </section>
  );
};
