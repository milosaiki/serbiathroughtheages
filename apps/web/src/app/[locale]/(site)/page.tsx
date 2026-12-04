import { Suspense } from "react";
import type { Metadata } from "next";
import Atlas from "@/components/atlas/Atlas";
import AtlasView from "@/ui/atlas/Atlas";
import Loading from "./loading";
import { type LocaleParams, localeAndAtlas, pageAlternates, routeLocale } from "@/services/i18n/server";

type PageProps = { params: Promise<LocaleParams> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return { alternates: pageAlternates(await routeLocale(params), "/") };
}

export default async function HomePage({ params }: PageProps) {
  const { locale, atlas } = await localeAndAtlas(params);

  if (atlas.eras.length === 0 || atlas.reigns.length === 0) {
    return <AtlasView.Empty locale={locale} />;
  }

  return (
    <Suspense fallback={<Loading />}>
      <Atlas locale={locale} atlas={atlas} />
    </Suspense>
  );
}
