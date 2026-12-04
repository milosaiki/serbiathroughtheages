import Form from "next/form";
import Link from "next/link";
import type { FilterOptions, SuggestionFilters } from "@/types/sync";
import { SelectField } from "@/ui/form/Field";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/suggestions/Suggestions.module.css";

type FiltersProps = { filters: SuggestionFilters; options: FilterOptions; clearHref: string; filtered: boolean };

/** GET form (next/form): filters land in the URL, work without JavaScript, and reset the cursor. */
export default function Filters({ filters, options, clearHref, filtered }: FiltersProps) {
  return (
    <Form className={styles.filters} action="/suggestions" role="search" aria-label="Filter suggestions">
      <SelectField name="status" label="Status" options={options.statuses} defaultValue={filters.status === "pending" ? "" : filters.status} emptyLabel="Pending" />
      <SelectField name="kind" label="Kind" options={options.kinds} defaultValue={filters.kind} emptyLabel="All kinds" />
      <SelectField name="entityType" label="Record type" options={options.entityTypes} defaultValue={filters.entityType} emptyLabel="All types" />
      <SelectField name="runId" label="Run" options={options.runs} defaultValue={filters.runId} emptyLabel="All runs" />
      {filters.entityId ? <input type="hidden" name="entityId" value={filters.entityId} /> : null}
      <div className={styles.buttons}>
        <button type="submit" className={controls.button}>
          Apply filters
        </button>
        {filtered ? (
          <Link href={clearHref} className={`${controls.button} ${controls.ghost}`}>
            Clear
          </Link>
        ) : null}
      </div>
      {filters.entityId ? (
        <p className={styles.filterNote}>
          Showing one record only: <code>{filters.entityId}</code>. Clear to see the whole queue.
        </p>
      ) : null}
    </Form>
  );
}
