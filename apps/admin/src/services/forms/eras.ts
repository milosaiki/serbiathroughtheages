import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNullableChoice, readNumber, readRing, readRows, readText } from "@/services/forms/fields";
import { eraTranslations } from "@/services/forms/translations";

export function parseEraForm(form: FormReader, mode: FormMode): ParsedForm {
  const border = readRing(form, "border");
  const kosovo = readRing(form, "kosovo");

  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    sort: readNumber(form, "sort"),
    short: readText(form, "short"),
    name: readText(form, "name"),
    yearsLabel: readText(form, "yearsLabel"),
    startYear: readNumber(form, "startYear"),
    endYear: readNumber(form, "endYear"),
    capital: readNullableChoice(form, "capital"),
    peopleLabel: readText(form, "peopleLabel"),
    summary: readText(form, "summary"),
    border: border.value,
    kosovo: kosovo.value,
    neighbors: readRows(form, "neighbors", (row) => ({
      label: readText(form, `${row}.label`),
      lon: readNumber(form, `${row}.lon`),
      lat: readNumber(form, `${row}.lat`),
    })),
    events: readRows(form, "events", (row) => ({ year: readText(form, `${row}.year`), text: readText(form, `${row}.text`) })),
    ...eraTranslations(form, mode),
  };

  const issues = [border.issue, kosovo.issue].filter((issue) => issue !== null);

  return { data, issues };
}
