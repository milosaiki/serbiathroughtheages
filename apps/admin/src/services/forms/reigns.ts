import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNullableChoice, readNullableText, readNumber, readRows } from "@/services/forms/fields";
import { reignTranslations } from "@/services/forms/translations";

/** Reign ids are assigned by the server, so create and update read the same fields. */
export function parseReignForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    sort: readNumber(form, "sort"),
    eraId: readChoice(form, "eraId"),
    rulerId: readNullableChoice(form, "rulerId"),
    startYear: readNumber(form, "startYear"),
    endYear: readNumber(form, "endYear"),
    label: readNullableText(form, "label"),
    note: readNullableText(form, "note"),
    title: readNullableText(form, "title"),
    text: readNullableText(form, "text"),
    figures: readRows(form, "figures", (row) => readChoice(form, row)),
    tone: readChoice(form, "tone"),
    ...reignTranslations(form, mode),
  };

  return { data, issues: [] };
}
