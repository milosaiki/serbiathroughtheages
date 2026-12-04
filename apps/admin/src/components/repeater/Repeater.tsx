"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import RepeaterView, { type RepeaterRow } from "@/ui/repeater/Repeater";

type RepeaterProps<T> = {
  /** Path prefix; rows are named `${name}.0`, `${name}.1`, … in display order. */
  name: string;
  legend: string;
  /** Singular noun for control labels: "Remove event 2". */
  itemLabel: string;
  items: T[];
  renderRow: (item: T | undefined, rowName: string, index: number) => ReactNode;
  error?: string;
  hint?: string;
  rowErrors?: (rowName: string) => string | undefined;
  /** Nested repeaters render compactly. */
  nested?: boolean;
};

type RowState<T> = { key: number; item: T | undefined };

function move<T>(rows: T[], from: number, to: number): T[] {
  if (to < 0 || to >= rows.length) {
    return rows;
  }

  const next = [...rows];
  const [row] = next.splice(from, 1);

  if (row === undefined) {
    return rows;
  }

  next.splice(to, 0, row);
  return next;
}

function focusFirstControl(container: HTMLElement | null, key: number): void {
  const row = container?.querySelector<HTMLElement>(`[data-row-key="${key}"]`);
  const control = row?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");

  control?.focus();
}

/** Add/remove/reorder rows. Inputs stay uncontrolled and keyed, so values move with their row. */
export default function Repeater<T>({ name, legend, itemLabel, items, renderRow, error, hint, rowErrors, nested }: RepeaterProps<T>) {
  const [rows, setRows] = useState<RowState<T>[]>(() => items.map((item, index) => ({ key: index, item })));
  const nextKey = useRef(items.length);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusKey === null) {
      return;
    }

    focusFirstControl(listRef.current, focusKey);
  }, [focusKey]);

  function add() {
    const key = nextKey.current;
    nextKey.current += 1;
    setRows((current) => [...current, { key, item: undefined }]);
    setFocusKey(key);
  }

  function remove(key: number) {
    setRows((current) => current.filter((row) => row.key !== key));
    addRef.current?.focus();
  }

  function shift(index: number, delta: number) {
    setRows((current) => move(current, index, index + delta));
  }

  const viewRows: RepeaterRow[] = rows.map((row, index) => {
    const rowName = `${name}.${index}`;

    return {
      key: row.key,
      name: rowName,
      position: index + 1,
      error: rowErrors?.(rowName),
      content: renderRow(row.item, rowName, index),
      onRemove: () => remove(row.key),
      onMoveUp: index > 0 ? () => shift(index, -1) : undefined,
      onMoveDown: index < rows.length - 1 ? () => shift(index, 1) : undefined,
    };
  });

  return (
    <RepeaterView
      name={name}
      legend={legend}
      itemLabel={itemLabel}
      rows={viewRows}
      error={error}
      hint={hint}
      nested={nested}
      onAdd={add}
      listRef={listRef}
      addRef={addRef}
    />
  );
}
