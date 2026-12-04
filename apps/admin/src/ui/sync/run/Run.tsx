import type { ReactNode } from "react";
import Link from "next/link";
import type { RunRow } from "@/types/sync";
import Notice from "@/ui/form/Notice";
import { RunStatusBadge } from "@/ui/sync/Badges";
import RunScope from "@/ui/sync/RunScope";
import { AI_SKIPPED, Warnings } from "@/ui/sync/Runs";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/sync/Sync.module.css";

type RunProps = { run: RunRow; live: ReactNode };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default function Run({ run, live }: RunProps) {
  return (
    <div className={styles.detail}>
      <section className={styles.panel} aria-labelledby="run-summary">
        <div className={styles.panelHead}>
          <h2 id="run-summary" className={styles.panelTitle}>
            Summary
          </h2>
          <div className={styles.actions}>
            <RunStatusBadge status={run.status} label={run.statusLabel} />
            {live}
          </div>
        </div>
        <dl className={styles.facts}>
          <Fact label="Scope">
            <RunScope scope={run.scope} />
          </Fact>
          <Fact label="Trigger">{run.trigger}</Fact>
          <Fact label="Triggered by">{run.triggeredBy}</Fact>
          <Fact label="Started">
            <time dateTime={run.startedIso}>{run.startedAt}</time>
          </Fact>
          <Fact label="Finished">{run.finishedAt}</Fact>
          <Fact label="Duration">{run.duration}</Fact>
        </dl>
      </section>

      {run.error ? (
        <Notice tone="error" title="The run failed.">
          {run.error}
        </Notice>
      ) : null}

      {!run.llmEnabled ? (
        <Notice tone="info" title={`${AI_SKIPPED}.`}>
          Set ANTHROPIC_API_KEY on the api to extract events and missing records from the article text.
        </Notice>
      ) : null}

      <section className={styles.panel} aria-labelledby="run-stats">
        <h2 id="run-stats" className={styles.panelTitle}>
          Results
        </h2>
        <dl className={styles.facts}>
          {run.stats.map((stat) => (
            <Fact key={stat.label} label={stat.label}>
              {stat.value}
            </Fact>
          ))}
        </dl>
        <Warnings warnings={run.warnings} open />
        <div className={styles.actions}>
          <Link href={run.suggestionsHref} className={`${controls.button} ${controls.primary}`}>
            Review this run&apos;s suggestions
          </Link>
          <Link href="/sync" className={`${controls.button} ${controls.ghost}`}>
            All runs
          </Link>
        </div>
      </section>
    </div>
  );
}

Run.Loading = function RunLoading() {
  return (
    <div className={styles.detail} aria-busy="true" aria-label="Loading run">
      <span className={`${styles.skeleton} ${styles.skeletonPanel}`} />
      <span className={`${styles.skeleton} ${styles.skeletonPanel}`} />
    </div>
  );
};
