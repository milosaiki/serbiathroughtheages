import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNumber, readRows, readText } from "@/services/forms/fields";
import { personTranslations } from "@/services/forms/translations";

export function parsePersonForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    name: readText(form, "name"),
    nameCyr: readText(form, "nameCyr"),
    title: readText(form, "title"),
    reignLabel: readText(form, "reignLabel"),
    reignRanges: readRows(form, "reignRanges", (row) => [readNumber(form, `${row}.0`), readNumber(form, `${row}.1`)]),
    life: readText(form, "life"),
    dynasty: readChoice(form, "dynasty"),
    bio: readText(form, "bio"),
    facts: readRows(form, "facts", (row) => readText(form, row)),
    relations: readRows(form, "relations", (row) => ({
      label: readText(form, `${row}.label`),
      values: readRows(form, `${row}.values`, (value) => readText(form, value)),
    })),
    ...personTranslations(form, mode),
  };

  return { data, issues: [] };
}
