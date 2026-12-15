import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readFlag, readNullableNumber, readNullableText, readNumber, readRows, readText } from "@/services/forms/fields";
import { battleTranslations } from "@/services/forms/translations";

export function parseBattleForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    eraId: readChoice(form, "eraId"),
    year: readNumber(form, "year"),
    dateLabel: readText(form, "dateLabel"),
    name: readText(form, "name"),
    place: readText(form, "place"),
    lon: readNullableNumber(form, "lon"),
    lat: readNullableNumber(form, "lat"),
    participants: readRows(form, "participants", (row) => readChoice(form, row)),
    notUnderRule: readFlag(form, "notUnderRule"),
    tone: readChoice(form, "tone"),
    result: readText(form, "result"),
    serbianSide: readText(form, "serbianSide"),
    opponent: readText(form, "opponent"),
    summary: readText(form, "summary"),
    background: readNullableText(form, "background"),
    course: readNullableText(form, "course"),
    aftermath: readNullableText(form, "aftermath"),
    facts: readRows(form, "facts", (row) => readText(form, row)),
    ...battleTranslations(form, mode),
  };

  return { data, issues: [] };
}
