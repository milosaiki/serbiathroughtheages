import type { FormMode } from "@/types/resource";
import { type FormReader, type ParsedForm, readChoice, readNumber, readText } from "@/services/forms/fields";
import { placeTranslations } from "@/services/forms/translations";

export function parsePlaceForm(form: FormReader, mode: FormMode): ParsedForm {
  const data = {
    ...(mode === "create" ? { id: readChoice(form, "id") } : {}),
    name: readText(form, "name"),
    kind: readChoice(form, "kind"),
    lon: readNumber(form, "lon"),
    lat: readNumber(form, "lat"),
    fromYear: readNumber(form, "fromYear"),
    toYear: readNumber(form, "toYear"),
    description: readText(form, "description"),
    ...placeTranslations(form, mode),
  };

  return { data, issues: [] };
}
