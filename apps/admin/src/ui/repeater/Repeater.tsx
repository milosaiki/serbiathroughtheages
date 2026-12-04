import type { ReactNode, Ref } from "react";
import { ROW_MARKER } from "@/services/forms/fields";
import { fieldId } from "@/services/forms/issues";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/repeater/Repeater.module.css";

export type RepeaterRow = {
  key: number;
  name: string;
  position: number;
  error?: string;
  content: ReactNode;
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
};

type RepeaterProps = {
  name: string;
  legend: string;
  itemLabel: string;
  rows: RepeaterRow[];
  error?: string;
  hint?: string;
  nested?: boolean;
  onAdd: () => void;
  listRef: Ref<HTMLOListElement>;
  addRef: Ref<HTMLButtonElement>;
};

type RowButtonProps = { label: string; symbol: string; onClick?: () => void; tone?: string };

function RowButton({ label, symbol, onClick, tone }: RowButtonProps) {
  return (
    <button
      type="button"
      className={`${controls.button} ${controls.ghost} ${controls.icon} ${tone ?? ""}`}
      aria-label={label}
      title={label}
      aria-disabled={onClick ? undefined : true}
      onClick={onClick}
    >
      <span aria-hidden="true">{symbol}</span>
    </button>
  );
}

function Row({ row, itemLabel }: { row: RepeaterRow; itemLabel: string }) {
  const label = `${itemLabel} ${row.position}`;

  return (
    <li className={styles.row} data-row-key={row.key} id={fieldId(row.name)}>
      <input type="hidden" name={`${row.name}.${ROW_MARKER}`} value="" />
      <span className={styles.position} aria-hidden="true">
        {row.position}
      </span>
      <div className={styles.content}>
        {row.content}
        {row.error ? <span className={controls.error}>{row.error}</span> : null}
      </div>
      <div className={styles.controls}>
        <RowButton label={`Move ${label} up`} symbol="↑" onClick={row.onMoveUp} />
        <RowButton label={`Move ${label} down`} symbol="↓" onClick={row.onMoveDown} />
        <RowButton label={`Remove ${label}`} symbol="✕" onClick={row.onRemove} tone={styles.remove} />
      </div>
    </li>
  );
}

export default function Repeater({ name, legend, itemLabel, rows, error, hint, nested, onAdd, listRef, addRef }: RepeaterProps) {
  const id = fieldId(name);

  return (
    <fieldset className={`${styles.repeater} ${nested ? styles.nested : ""}`} id={id} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className={styles.legend}>
        {legend}
        <span className={styles.count}>{rows.length}</span>
      </legend>
      {hint ? <p className={controls.hint}>{hint}</p> : null}
      {rows.length === 0 ? <Repeater.Empty itemLabel={itemLabel} /> : null}
      <ol ref={listRef} className={styles.list}>
        {rows.map((row) => (
          <Row key={row.key} row={row} itemLabel={itemLabel} />
        ))}
      </ol>
      {error ? (
        <span id={`${id}-error`} className={controls.error}>
          {error}
        </span>
      ) : null}
      <div>
        <button ref={addRef} type="button" className={`${controls.button} ${styles.add}`} onClick={onAdd}>
          <span aria-hidden="true">+</span> Add {itemLabel}
        </button>
      </div>
    </fieldset>
  );
}

Repeater.Empty = function RepeaterEmpty({ itemLabel }: { itemLabel: string }) {
  return <p className={styles.empty}>No {itemLabel}s yet.</p>;
};
