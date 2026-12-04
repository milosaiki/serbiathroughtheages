// The source add form and the source toggle, read from FormData into contract bodies. Pure.

import type { z } from "zod";
import { fieldId, friendlyError } from "@/services/forms/issues";
import type { SourceFieldNames } from "@/services/sync/errors";

/**
 * Input names of the add-source forms. Prefixed so their DOM ids (`f-sourceUrl`) never collide with
 * the record form on the same edit page (dynasties have a `label` field).
 */
export const SOURCE_FIELDS: SourceFieldNames = { url: "sourceUrl", label: "sourceLabel" };

/** Name of the hidden input the enabled switch submits ("true" / "false"). */
export const ENABLED_FIELD = "enabled";

/**
 * DOM id of one row's inline label input. It submits as `SOURCE_FIELDS.label` like the add form, so
 * its id carries the source id: the add form and every row stay distinct on the page.
 */
export function labelInputId(sourceId: string): string {
  return fieldId(`${SOURCE_FIELDS.label}-${sourceId}`);
}

export type SourceForm<T> = { ok: true; body: T } | { ok: false; fieldErrors: Record<string, string> };

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

/** `{ url, label? }`: a blank label is left out, so it is simply "no label". */
export function sourceFormValues(formData: FormData): { url: string; label?: string } {
  const url = text(formData.get(SOURCE_FIELDS.url));
  const label = text(formData.get(SOURCE_FIELDS.label)).trim();

  return label.length > 0 ? { url, label } : { url };
}

function inputName(path: readonly PropertyKey[]): string {
  if (path[0] === "label") {
    return SOURCE_FIELDS.label;
  }

  return SOURCE_FIELDS.url;
}

const URL_REQUIRED = "Enter the page's full https:// URL";

/** Validates against a contract create schema; issues are keyed by input name. */
export function readSourceForm<T>(schema: z.ZodType<T>, formData: FormData): SourceForm<T> {
  const values = sourceFormValues(formData);

  if (values.url.trim().length === 0) {
    return { ok: false, fieldErrors: { [SOURCE_FIELDS.url]: URL_REQUIRED } };
  }

  const parsed = schema.safeParse(values, { error: friendlyError });

  if (parsed.success) {
    return { ok: true, body: parsed.data };
  }

  const fieldErrors: Record<string, string> = {};

  for (const issue of parsed.error.issues) {
    const name = inputName(issue.path);

    if (!(name in fieldErrors)) {
      fieldErrors[name] = issue.message;
    }
  }

  return { ok: false, fieldErrors };
}

/** PATCH body candidate: `enabled` from the switch, `label` when the label input is present (blank → null clears it). */
export function readSourceUpdate(formData: FormData): Record<string, unknown> {
  const update: Record<string, unknown> = {};
  const enabled = formData.get(ENABLED_FIELD);

  if (enabled === "true" || enabled === "false") {
    update.enabled = enabled === "true";
  }

  if (formData.has(SOURCE_FIELDS.label)) {
    const label = text(formData.get(SOURCE_FIELDS.label)).trim();
    update.label = label.length > 0 ? label : null;
  }

  return update;
}
