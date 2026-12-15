// Serbian (Cyrillic) overlay inputs → `translations`. Inputs are named `translations.sr.<field>` so the
// shared schemas' issue paths land on them. Blank strings and rows are dropped; `sr` is omitted when
// nothing is filled in.
//
// The api replaces the stored `translations` as a whole when the body carries it, and keeps them when it
// doesn't. Resource forms always render the section (prefilled from the stored value), so an update from
// the form sends exactly what is shown: `{}` when the section is empty (clears), never silently dropped.

import type { FormMode } from "@/types/resource";
import { type FormReader, readRows, rowIndices } from "@/services/forms/fields";

export const SR = "translations.sr";

/** Hidden input next to an index-matched Serbian input, carrying the English text it stands for. */
export const ENGLISH_SUFFIX = "_en";

type Overlay = Record<string, unknown>;

function trimmed(form: FormReader, name: string): string {
  return form.get(name)?.trim() ?? "";
}

function text(form: FormReader, key: string): string | undefined {
  const value = trimmed(form, `${SR}.${key}`);

  return value.length > 0 ? value : undefined;
}

/**
 * Index-matched list under `prefix` (`prefix.0`, `prefix.1`, …). Serbian text can't skip an index, so blanks
 * before the last filled item take their English text and trailing blanks are dropped.
 */
function matched(form: FormReader, prefix: string): string[] | undefined {
  const indices = rowIndices(form, prefix);
  const last = indices.reduce((found, index) => (trimmed(form, `${prefix}.${index}`).length > 0 ? index : found), -1);

  if (last < 0) {
    return undefined;
  }

  return Array.from({ length: last + 1 }, (_, index) => trimmed(form, `${prefix}.${index}`) || trimmed(form, `${prefix}.${index}.${ENGLISH_SUFFIX}`));
}

function strings(form: FormReader, key: string): string[] | undefined {
  const items = readRows(form, `${SR}.${key}`, (row) => trimmed(form, row)).filter((item) => item.length > 0);

  return items.length > 0 ? items : undefined;
}

function finish(form: FormReader, mode: FormMode, overlay: Overlay): { translations?: { sr?: Overlay } } {
  const sr = Object.fromEntries(Object.entries(overlay).filter(([, value]) => value !== undefined));

  if (Object.keys(sr).length > 0) {
    return { translations: { sr } };
  }

  const rendered = form.names().some((name) => name.startsWith(`${SR}.`));

  return mode === "update" && rendered ? { translations: {} } : {};
}

export function eraTranslations(form: FormReader, mode: FormMode) {
  const events = readRows(form, `${SR}.events`, (row) => ({ year: trimmed(form, `${row}.year`), text: trimmed(form, `${row}.text`) })).filter(
    (event) => event.year.length > 0 || event.text.length > 0,
  );

  return finish(form, mode, {
    short: text(form, "short"),
    name: text(form, "name"),
    yearsLabel: text(form, "yearsLabel"),
    peopleLabel: text(form, "peopleLabel"),
    summary: text(form, "summary"),
    neighbors: matched(form, `${SR}.neighbors`),
    events: events.length > 0 ? events : undefined,
  });
}

export function personTranslations(form: FormReader, mode: FormMode) {
  const relations = readRows(form, `${SR}.relations`, (row) => ({
    label: trimmed(form, `${row}.label`),
    values: readRows(form, `${row}.values`, (value) => trimmed(form, value)).filter((value) => value.length > 0),
  })).filter((relation) => relation.label.length > 0 || relation.values.length > 0);

  return finish(form, mode, {
    name: text(form, "name"),
    title: text(form, "title"),
    reignLabel: text(form, "reignLabel"),
    life: text(form, "life"),
    bio: text(form, "bio"),
    facts: strings(form, "facts"),
    relations: relations.length > 0 ? relations : undefined,
  });
}

export function battleTranslations(form: FormReader, mode: FormMode) {
  return finish(form, mode, {
    dateLabel: text(form, "dateLabel"),
    name: text(form, "name"),
    place: text(form, "place"),
    result: text(form, "result"),
    serbianSide: text(form, "serbianSide"),
    opponent: text(form, "opponent"),
    summary: text(form, "summary"),
    background: text(form, "background"),
    course: text(form, "course"),
    aftermath: text(form, "aftermath"),
    facts: strings(form, "facts"),
  });
}

export function reignTranslations(form: FormReader, mode: FormMode) {
  return finish(form, mode, { label: text(form, "label"), note: text(form, "note"), title: text(form, "title"), text: text(form, "text") });
}

export function dynastyTranslations(form: FormReader, mode: FormMode) {
  const prefix = `${SR}.generations`;
  const generations = rowIndices(form, prefix).map((generation) => matched(form, `${prefix}.${generation}`) ?? []);

  while (generations.length > 0 && generations[generations.length - 1]?.length === 0) {
    generations.pop();
  }

  return finish(form, mode, {
    label: text(form, "label"),
    span: text(form, "span"),
    name: text(form, "name"),
    note: text(form, "note"),
    generations: generations.length > 0 ? generations : undefined,
  });
}

export function cityTranslations(form: FormReader, mode: FormMode) {
  return finish(form, mode, { name: text(form, "name") });
}

export function placeTranslations(form: FormReader, mode: FormMode) {
  return finish(form, mode, { name: text(form, "name"), description: text(form, "description") });
}
