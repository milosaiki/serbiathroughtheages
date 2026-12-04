"use client";

import type { SourceItem } from "@/types/sync";
import { useFocusAfterRemoval } from "@/hooks/useFocusAfterRemoval";
import SourcesView from "@/ui/sources/Sources";

/** The global sources list. Loading, error and unavailable states are rendered by the route. */
export default function Sources({ rows }: { rows: SourceItem[] }) {
  const headingRef = useFocusAfterRemoval<HTMLHeadingElement>(rows.map((row) => row.id));

  return <SourcesView rows={rows} headingRef={headingRef} />;
}
