import { redirect } from "next/navigation";
import { localePath } from "@/services/i18n/locales";
import { type LocaleParams, localeAndAtlas } from "@/services/i18n/server";

export default async function DynastiesPage({ params }: { params: Promise<LocaleParams> }) {
  const { locale, atlas } = await localeAndAtlas(params);
  redirect(localePath(locale, `/dynasties/${atlas.dynasties[0]?.id ?? "nemanjic"}`));
}
