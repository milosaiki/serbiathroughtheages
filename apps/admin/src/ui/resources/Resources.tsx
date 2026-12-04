import Link from "next/link";
import type { Cell, Column, Row } from "@/types/resource";
import Notice from "@/ui/form/Notice";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/resources/Resources.module.css";

type ResourcesProps = {
  label: string;
  columns: Column[];
  rows: Row[];
  total: number;
  query: string;
  onQueryChange: (query: string) => void;
  onClear: () => void;
};

const TAG_VARIANTS: Record<string, string | undefined> = { win: styles.win, loss: styles.loss, mixed: styles.mixed };

function CellContent({ cell, column, href }: { cell: Cell; column: Column; href: string }) {
  if (column.kind === "primary") {
    return (
      <Link href={href} className={styles.primary}>
        {cell.text}
      </Link>
    );
  }

  if (column.kind === "tag") {
    return <span className={`${styles.tag} ${TAG_VARIANTS[cell.variant ?? ""] ?? ""}`}>{cell.text}</span>;
  }

  return <>{cell.text}</>;
}

function Table({ label, columns, rows }: { label: string; columns: Column[]; rows: Row[] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="visually-hidden">{label}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.kind === "number" ? styles.number : undefined}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => {
                const column = columns[index];

                if (!column) {
                  return null;
                }

                return (
                  <td key={column.key} data-label={column.label} className={column.kind === "number" ? styles.number : undefined}>
                    <CellContent cell={cell} column={column} href={row.href} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Resources({ label, columns, rows, total, query, onQueryChange, onClear }: ResourcesProps) {
  const filtered = query.trim().length > 0;

  return (
    <div className={styles.list}>
      <div className={styles.toolbar} role="search">
        <label htmlFor="list-filter" className="visually-hidden">
          Filter {label.toLowerCase()}
        </label>
        <input
          id="list-filter"
          type="search"
          className={`${controls.input} ${styles.filter}`}
          placeholder={`Filter ${label.toLowerCase()}…`}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          autoComplete="off"
        />
        <span className={styles.count} aria-live="polite">
          {filtered ? `${rows.length} of ${total}` : `${total} total`}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className={styles.noMatch}>
          <p>No {label.toLowerCase()} match “{query.trim()}”.</p>
          <button type="button" className={controls.button} onClick={onClear}>
            Clear filter
          </button>
        </div>
      ) : (
        <Table label={label} columns={columns} rows={rows} />
      )}
    </div>
  );
}

Resources.Loading = function ResourcesLoading() {
  return (
    <div className={styles.list} aria-busy="true" aria-label="Loading list">
      <span className={`${styles.skeleton} ${styles.skeletonFilter}`} />
      <div className={styles.tableWrap}>
        {Array.from({ length: 8 }, (_, index) => (
          <span key={index} className={`${styles.skeleton} ${styles.skeletonRow}`} />
        ))}
      </div>
    </div>
  );
};

Resources.Empty = function ResourcesEmpty({ label, singular, newHref }: { label: string; singular: string; newHref: string }) {
  return (
    <div className={styles.empty}>
      <h2 className={styles.emptyTitle}>No {label.toLowerCase()} yet</h2>
      <p>Content you add here appears on the public atlas.</p>
      <Link href={newHref} className={`${controls.button} ${controls.primary}`}>
        Create the first {singular}
      </Link>
    </div>
  );
};

Resources.Error = function ResourcesError({ label, message, retryHref }: { label: string; message: string; retryHref: string }) {
  return (
    <Notice
      tone="error"
      title={`Couldn't load ${label.toLowerCase()}.`}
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
