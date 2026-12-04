import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNumber, readText } from "@/services/forms/fields";
import { cityTranslations } from "@/services/forms/translations";

export function parseCityForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    name: readText(form, "name"),
    lon: readNumber(form, "lon"),
    lat: readNumber(form, "lat"),
    ...cityTranslations(form, mode),
  };

  return { data, issues: [] };
}
