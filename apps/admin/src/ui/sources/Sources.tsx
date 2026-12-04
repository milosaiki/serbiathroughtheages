import type { Ref } from "react";
import type { SourceItem } from "@/types/sync";
import AddSource from "@/components/sources/addSource/AddSource";
import SourceRow from "@/components/sources/sourceRow/SourceRow";
import AddSourceView from "@/ui/sources/addSource/AddSource";
import Notice from "@/ui/form/Notice";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/sources/Sources.module.css";

type SourcesProps = {
  rows: SourceItem[];
  /** Focus target after a row is removed. */
  headingRef: Ref<HTMLHeadingElement>;
};

const GLOBAL = { kind: "global" } as const;

const URL_HINT = "An English Wikipedia article, or any public https page about Serbian history.";

function AddPanel() {
  return (
    <section className={styles.panel} aria-labelledby="add-source-title">
      <h2 id="add-source-title" className={styles.heading}>
        Add a source
      </h2>
      <AddSource scope={GLOBAL} urlHint={URL_HINT} />
    </section>
  );
}

function Empty() {
  return (
    <div className={styles.empty}>
      <h3 className={styles.emptyTitle}>No sources yet</h3>
      <p className={styles.muted}>The monthly sync reads every enabled source. Add a Wikipedia article or another page above, then start a sync from Sync runs.</p>
    </div>
  );
}

/** The Sources screen: add form, then the list in the order runs read it. */
export default function Sources({ rows, headingRef }: SourcesProps) {
  const enabled = rows.filter((row) => row.enabled !== false).length;

  return (
    <div className={styles.sources}>
      <AddPanel />
      <section className={styles.sources} aria-labelledby="sources-title">
        <h2 id="sources-title" ref={headingRef} tabIndex={-1} className={`${styles.heading} ${styles.focusTarget}`}>
          Sources{rows.length > 0 ? ` (${enabled} of ${rows.length} enabled)` : ""}
        </h2>
        {rows.length === 0 ? (
          <Empty />
        ) : (
          <ul className={styles.list}>
            {rows.map((row) => (
              <SourceRow key={row.id} row={row} scope={GLOBAL} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

Sources.Loading = function SourcesLoading() {
  return (
    <div className={styles.sources} aria-busy="true" aria-label="Loading sources">
      <AddSourceView.Loading />
      {Array.from({ length: 4 }, (_, index) => (
        <span key={index} className={`${styles.skeleton} ${styles.skeletonRow}`} aria-hidden="true" />
      ))}
    </div>
  );
};

Sources.Error = function SourcesError({ message, retryHref }: { message: string; retryHref: string }) {
  return (
    <Notice
      tone="error"
      title="Couldn't load sources."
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

Sources.Unavailable = function SourcesUnavailable() {
  return (
    <Notice tone="info" title="Not available yet.">
      This api doesn&apos;t serve the sources endpoints yet.
    </Notice>
  );
};
