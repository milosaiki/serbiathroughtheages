"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { ListView } from "@/types/resource";
import { filterRows } from "@/services/resources/rows";
import ResourcesView from "@/ui/resources/Resources";

type ResourcesProps = { view: ListView; label: string; singular: string; newHref: string };

/** Client-side text filter over the server-rendered rows. */
export default function Resources({ view, label, singular, newHref }: ResourcesProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const rows = useMemo(() => filterRows(view.rows, deferredQuery), [view.rows, deferredQuery]);

  if (view.rows.length === 0) {
    return <ResourcesView.Empty label={label} singular={singular} newHref={newHref} />;
  }

  return (
    <ResourcesView
      label={label}
      columns={view.columns}
      rows={rows}
      total={view.rows.length}
      query={query}
      onQueryChange={setQuery}
      onClear={() => setQuery("")}
    />
  );
}
