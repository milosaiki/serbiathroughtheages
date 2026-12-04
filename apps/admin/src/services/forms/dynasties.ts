import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNumber, readRows, readText } from "@/services/forms/fields";
import { dynastyTranslations } from "@/services/forms/translations";

export function parseDynastyForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    sort: readNumber(form, "sort"),
    label: readText(form, "label"),
    span: readText(form, "span"),
    name: readText(form, "name"),
    note: readText(form, "note"),
    generations: readRows(form, "generations", (generation) =>
      readRows(form, generation, (group) => ({
        from: readText(form, `${group}.from`),
        people: readRows(form, `${group}.people`, (person) => readChoice(form, person)),
      })),
    ),
    ...dynastyTranslations(form, mode),
  };

  return { data, issues: [] };
}
