"use client";

import { useEffect, useMemo, useRef } from "react";
import type { SyncEntityType } from "@srb/contracts";
import type { SourceItem } from "@/types/sync";
import { useFocusAfterRemoval } from "@/hooks/useFocusAfterRemoval";
import EntitySourcesView from "@/ui/wiki/entitySources/EntitySources";

type EntitySourcesProps = { entityType: SyncEntityType; entityId: string; sources: SourceItem[]; canAdd: boolean };

/**
 * One record's extra sources. Keeps keyboard focus in the section when a removed row, or the add
 * form (hidden once the record reaches the limit), takes the focused element with it.
 */
export default function EntitySources({ entityType, entityId, sources, canAdd }: EntitySourcesProps) {
  const scope = useMemo(() => ({ kind: "entity" as const, entityType, entityId }), [entityType, entityId]);
  const headingRef = useFocusAfterRemoval<HTMLHeadingElement>(sources.map((source) => source.id));
  const couldAdd = useRef(canAdd);

  useEffect(() => {
    const hidden = couldAdd.current && !canAdd;
    couldAdd.current = canAdd;
    const active = document.activeElement;

    if (!hidden || (active && active !== document.body)) {
      return;
    }

    headingRef.current?.focus();
  }, [canAdd, headingRef]);

  return <EntitySourcesView scope={scope} sources={sources} canAdd={canAdd} headingRef={headingRef} />;
}
