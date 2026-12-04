import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PersonView from "@/ui/people/person/Person";
import { getAtlas } from "@/services/history/historyService";
import { findPerson } from "@/services/history/selectors";
import { personDetail } from "@/services/history/personDetail";
import { SEGMENTS } from "@/services/i18n/locales";
import { type LocaleParams, localeAndAtlas, pageAlternates } from "@/services/i18n/server";

type PageProps = { params: Promise<LocaleParams & { id: string }> };

export async function generateStaticParams() {
  const ids = (await getAtlas("en")).people.map((p) => p.id);
  return SEGMENTS.flatMap((locale) => ids.map((id) => ({ locale, id })));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const person = findPerson(atlas, id);
  return person ? { title: person.name, description: person.bio, alternates: pageAlternates(locale, `/people/${person.id}`) } : {};
}

export default async function PersonPage({ params }: PageProps) {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const person = findPerson(atlas, id);

  if (!person) {
    notFound();
  }

  return (
    <div className="page" style={{ paddingTop: 48, maxWidth: 760 }}>
      <PersonView locale={locale} person={personDetail(atlas, person, locale)} />
    </div>
  );
}
