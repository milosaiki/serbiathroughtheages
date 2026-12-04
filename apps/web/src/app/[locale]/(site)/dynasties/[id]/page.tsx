import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DynastyView, { TREE_ID } from "@/ui/dynasties/dynasty/Dynasty";
import ScrollCenter from "@/components/scroll/ScrollCenter";
import PersonLink from "@/components/people/personLink/PersonLink";
import ToneSync from "@/components/tone/ToneSync";
import { toneForDynasty } from "@/services/history/tone";
import { getAtlas } from "@/services/history/historyService";
import { findPerson } from "@/services/history/selectors";
import { personLinkData } from "@/services/history/personDetail";
import { dynastyArms } from "@/services/history/media";
import { type Locale, SEGMENTS } from "@/services/i18n/locales";
import { type LocaleParams, localeAndAtlas, pageAlternates } from "@/services/i18n/server";
import type { Atlas, DynastyTree } from "@/types/history";

type PageProps = { params: Promise<LocaleParams & { id: string }> };

export async function generateStaticParams() {
  const ids = (await getAtlas("en")).dynasties.map((d) => d.id);
  return SEGMENTS.flatMap((locale) => ids.map((id) => ({ locale, id })));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const tree = atlas.dynasties.find((d) => d.id === id);
  return tree ? { title: tree.name, description: tree.note, alternates: pageAlternates(locale, `/dynasties/${tree.id}`) } : {};
}

function dynastyVM(atlas: Atlas, tree: DynastyTree, locale: Locale) {
  return {
    id: tree.id,
    name: tree.name,
    note: tree.note,
    arms: dynastyArms(atlas, tree, locale),
    tabs: atlas.dynasties.map((d) => ({ id: d.id, label: d.label, span: d.span, active: d.id === tree.id })),
    generations: tree.generations.map((g, i) => ({ key: `${tree.id}-${i}`, groups: g })),
  };
}

export default async function DynastyPage({ params }: PageProps) {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const tree = atlas.dynasties.find((d) => d.id === id);

  if (!tree) {
    notFound();
  }

  function renderPerson(personId: string) {
    const person = findPerson(atlas, personId);
    if (!person) {
      return null;
    }
    const subtitle = person.reignLabel !== "—" ? person.reignLabel : person.life;
    return <PersonLink variant="node" person={personLinkData(atlas, person, locale, subtitle)} />;
  }

  return (
    <>
      <ToneSync tone={toneForDynasty(tree.id)} />
      <DynastyView locale={locale} dynasty={dynastyVM(atlas, tree, locale)} renderPerson={renderPerson} />
      <ScrollCenter targetId={TREE_ID} />
    </>
  );
}
