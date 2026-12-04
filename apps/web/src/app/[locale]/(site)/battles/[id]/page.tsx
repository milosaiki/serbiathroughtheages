import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BattleView from "@/ui/battles/battle/Battle";
import PersonLink from "@/components/people/personLink/PersonLink";
import ToneSync from "@/components/tone/ToneSync";
import { getAtlas } from "@/services/history/historyService";
import { findBattle, findPerson, reignOfBattle } from "@/services/history/selectors";
import { battleDetail } from "@/services/history/battleDetail";
import { personLinkData } from "@/services/history/personDetail";
import { SEGMENTS } from "@/services/i18n/locales";
import { type LocaleParams, localeAndAtlas, pageAlternates } from "@/services/i18n/server";

type PageProps = { params: Promise<LocaleParams & { id: string }> };

export async function generateStaticParams() {
  const ids = (await getAtlas("en")).battles.map((b) => b.id);
  return SEGMENTS.flatMap((locale) => ids.map((id) => ({ locale, id })));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const battle = findBattle(atlas, id);
  return battle ? { title: battle.name, description: battle.summary, alternates: pageAlternates(locale, `/battles/${battle.id}`) } : {};
}

export default async function BattlePage({ params }: PageProps) {
  const [{ locale, atlas }, { id }] = await Promise.all([localeAndAtlas(params), params]);
  const battle = findBattle(atlas, id);

  if (!battle) {
    notFound();
  }

  const reign = reignOfBattle(atlas, battle);
  const ruler = reign?.rulerId ? findPerson(atlas, reign.rulerId) : undefined;
  const people = battle.participants.map((pid) => findPerson(atlas, pid)).filter((p) => p !== undefined);

  return (
    <>
      <ToneSync tone={reign?.tone ?? "medieval"} eraId={battle.eraId} />
      <BattleView
        locale={locale}
        battle={battleDetail(atlas, battle)}
        rulerSlot={ruler ? <PersonLink person={personLinkData(atlas, ruler, locale)} size={52} /> : null}
        peopleSlot={people.length > 0 ? people.map((p) => <PersonLink key={p.id} person={personLinkData(atlas, p, locale)} />) : null}
      />
    </>
  );
}
