import type { Ref } from "react";
import { MAX_ENTITY_SOURCES } from "@srb/contracts";
import type { SourceItem, SourceScope } from "@/types/sync";
import AddSource from "@/components/sources/addSource/AddSource";
import SourceRow from "@/components/sources/sourceRow/SourceRow";
import sources from "@/ui/sources/Sources.module.css";
import styles from "@/ui/wiki/WikiPanel.module.css";

type EntitySourcesProps = {
  scope: Extract<SourceScope, { kind: "entity" }>;
  sources: SourceItem[];
  canAdd: boolean;
  /** Focus target after a row is removed or the add form goes away at the limit. */
  headingRef: Ref<HTMLHeadingElement>;
};

export const ENTITY_SOURCES_HINT = "Read for text only. Facts and images come from the Wikipedia link.";

/** "Other sources" under the Wikipedia link: extra pages this record's sync reads for text. */
export default function EntitySources({ scope, sources: rows, canAdd, headingRef }: EntitySourcesProps) {
  return (
    <div className={styles.section}>
      <h3 ref={headingRef} tabIndex={-1} className={`${styles.subtitle} ${sources.focusTarget}`}>
        Other sources{rows.length > 0 ? ` (${rows.length} of ${MAX_ENTITY_SOURCES})` : ""}
      </h3>
      {rows.length === 0 ? (
        <p className={styles.muted}>No other sources. Add pages about this record, e.g. an encyclopedia entry, for its sync to draft text from.</p>
      ) : (
        <ul className={sources.list}>
          {rows.map((row) => (
            <SourceRow key={row.id} row={row} scope={scope} />
          ))}
        </ul>
      )}
      {canAdd ? (
        <AddSource scope={scope} urlHint={ENTITY_SOURCES_HINT} />
      ) : (
        <p className={styles.muted}>
          {ENTITY_SOURCES_HINT} This record has the most sources it can have ({MAX_ENTITY_SOURCES}): remove one to add another.
        </p>
      )}
    </div>
  );
}
