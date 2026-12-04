import type { Atlas, Person } from "@/types/history";
import type { PersonDetailVM, RelationItem } from "@/ui/people/person/Person";
import type { PersonLinkData } from "@/ui/people/personLink/PersonLink";
import { battlesForPerson, dynastyOfPerson, findPerson } from "./selectors";
import type { Locale } from "@/services/i18n/locales";
import { getMessages } from "@/services/i18n/messages";
import { personPortrait } from "./media";

function relationItem(atlas: Atlas, value: string): RelationItem {
  const person = findPerson(atlas, value);
  if (!person) {
    return { kind: "text", label: value };
  }
  return { kind: "person", id: person.id, label: person.name };
}

export function personDetail(atlas: Atlas, person: Person, locale: Locale): PersonDetailVM {
  const treeId = dynastyOfPerson(atlas, person.id);
  const tree = atlas.dynasties.find((d) => d.id === treeId);
  return {
    id: person.id,
    name: person.name,
    nameCyr: person.nameCyr,
    title: person.title,
    reign: person.reignLabel,
    life: person.life,
    dynasty: person.dynasty,
    dynastyLabel: getMessages(locale).dynasties[person.dynasty],
    portrait: personPortrait(atlas, person, locale),
    bio: person.bio,
    facts: person.facts,
    relations: person.relations.map((r) => ({ label: r.label, items: r.values.map((v) => relationItem(atlas, v)) })),
    tree: tree ? { id: tree.id, label: tree.label } : null,
    battles: battlesForPerson(atlas, person).map(({ battle, role }) => ({ id: battle.id, year: battle.year, name: battle.name, role, tone: battle.tone, result: battle.result })),
  };
}

export function personLinkData(atlas: Atlas, person: Person, locale: Locale, subtitle: string = `${person.title} · ${person.reignLabel}`): PersonLinkData {
  return { id: person.id, name: person.name, nameCyr: person.nameCyr, dynasty: person.dynasty, subtitle, image: personPortrait(atlas, person, locale) };
}
