// FormData → payload primitives. Inputs are named by dotted paths that match the zod/api issue
// paths (`events.2.text`, `generations.0.1.people.3`), so errors map straight back onto fields.
// Every repeater row also submits a `<row>._row` marker, so an empty row still counts as a row.

import type { FieldIssue } from "@srb/contracts";

export const ROW_MARKER = "_row";

export type FormReader = {
  get(name: string): string | undefined;
  names(): string[];
};

export type ParsedForm = { data: Record<string, unknown>; issues: FieldIssue[] };

export function formReader(formData: FormData): FormReader {
  const values = new Map<string, string>();

  for (const [name, value] of formData.entries()) {
    if (typeof value === "string" && !values.has(name)) {
      values.set(name, value);
    }
  }

  return { get: (name) => values.get(name), names: () => [...values.keys()] };
}

/** Required text. Left untrimmed: the shared schemas trim and report "Required". */
export function readText(form: FormReader, name: string): string | undefined {
  return form.get(name);
}

/** Nullable text: blank → null. */
export function readNullableText(form: FormReader, name: string): string | null {
  const value = form.get(name)?.trim() ?? "";

  return value.length > 0 ? value : null;
}

/** Slug or enum choice: blank → undefined (reported as "Required"). */
export function readChoice(form: FormReader, name: string): string | undefined {
  const value = form.get(name)?.trim() ?? "";

  return value.length > 0 ? value : undefined;
}

/** Optional reference: blank → null. */
export function readNullableChoice(form: FormReader, name: string): string | null {
  return readChoice(form, name) ?? null;
}

function toNumber(raw: string): number {
  const normalized = raw.trim().replace(",", ".");

  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(normalized) ? Number(normalized) : Number.NaN;
}

/** Required number: blank → undefined ("Required"), garbage → NaN ("Enter a number"). */
export function readNumber(form: FormReader, name: string): number | undefined {
  const raw = form.get(name) ?? "";

  return raw.trim().length > 0 ? toNumber(raw) : undefined;
}

/** Nullable number: blank → null. */
export function readNullableNumber(form: FormReader, name: string): number | null {
  return readNumber(form, name) ?? null;
}

/** Checkbox: present (any value) → true. */
export function readFlag(form: FormReader, name: string): boolean {
  return form.get(name) !== undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Sorted, distinct row indices present under `prefix` (`prefix.N` or `prefix.N.*`). */
export function rowIndices(form: FormReader, prefix: string): number[] {
  const pattern = new RegExp(`^${escapeRegExp(prefix)}\\.(\\d+)(?:\\.|$)`);
  const indices = new Set<number>();

  for (const name of form.names()) {
    const match = pattern.exec(name);

    if (match) {
      indices.add(Number(match[1]));
    }
  }

  return [...indices].sort((a, b) => a - b);
}

/** Reads every row under `prefix`, compacted in index order. */
export function readRows<T>(form: FormReader, prefix: string, readRow: (rowPrefix: string) => T): T[] {
  return rowIndices(form, prefix).map((index) => readRow(`${prefix}.${index}`));
}

export type RingRead = { value: unknown; issue: FieldIssue | null };

/** Coordinate ring JSON textarea plus its `<name>.clear` checkbox. Blank or cleared → null. */
export function readRing(form: FormReader, name: string): RingRead {
  if (readFlag(form, `${name}.clear`)) {
    return { value: null, issue: null };
  }

  const raw = form.get(name)?.trim() ?? "";

  if (raw.length === 0) {
    return { value: null, issue: null };
  }

  try {
    return { value: JSON.parse(raw), issue: null };
  } catch {
    return { value: undefined, issue: { path: name, message: "Not valid JSON. Paste an array of [lon, lat] pairs." } };
  }
}
