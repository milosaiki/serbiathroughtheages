import type { Metadata } from "next";
import Battles from "@/components/battles/Battles";
import ToneSync from "@/components/tone/ToneSync";
import { getMessages } from "@/services/i18n/messages";
import { type LocaleParams, localeAndAtlas, pageAlternates, routeLocale } from "@/services/i18n/server";

type PageProps = { params: Promise<LocaleParams> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await routeLocale(params);
  return { title: getMessages(locale).battles.title, alternates: pageAlternates(locale, "/battles") };
}

export default async function BattlesPage({ params }: PageProps) {
  const { locale, atlas } = await localeAndAtlas(params);
  return (
    <>
      <ToneSync tone="medieval" />
      <Battles locale={locale} atlas={atlas} />
    </>
  );
}
