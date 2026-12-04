import type { Battle, City, DynastyTree, Era, Person, Place, Reign, Resource } from "@srb/contracts";
import type { EntityMap, Option } from "@/types/resource";

export function yearRange(start: number, end: number): string {
  return start === end ? `${start}` : `${start}–${end}`;
}

/** Ruler name when the reign has one, otherwise its title. */
export function reignName(reign: Reign, peopleNames: ReadonlyMap<string, string>): string {
  if (reign.rulerId) {
    return peopleNames.get(reign.rulerId) ?? reign.rulerId;
  }

  return reign.title ?? "Untitled reign";
}

export function reignLabel(reign: Reign, peopleNames: ReadonlyMap<string, string>): string {
  return `#${reign.sort} ${reignName(reign, peopleNames)} (${yearRange(reign.startYear, reign.endYear)})`;
}

type LabelFns = { [R in Resource]: (entity: EntityMap[R], peopleNames: ReadonlyMap<string, string>) => string };

const LABELS: LabelFns = {
  eras: (era: Era) => era.name,
  people: (person: Person) => person.name,
  battles: (battle: Battle) => `${battle.name} (${battle.year})`,
  reigns: (reign: Reign, names) => reignLabel(reign, names),
  dynasties: (dynasty: DynastyTree) => dynasty.name,
  cities: (city: City) => city.name,
  places: (place: Place) => place.name,
};

/** Human-readable name of any entity, used in notices, delete confirmations and reference lists. */
export function entityLabel<R extends Resource>(resource: R, entity: EntityMap[R], peopleNames: ReadonlyMap<string, string> = new Map()): string {
  const label: (entity: EntityMap[R], names: ReadonlyMap<string, string>) => string = LABELS[resource];

  return label(entity, peopleNames);
}

export function nameMap<T extends { id: string; name: string }>(items: T[]): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.name]));
}

export function toOptions<T extends { id: string; name: string }>(items: T[]): Option[] {
  return items.map((item) => ({ value: item.id, label: `${item.name} (${item.id})` }));
}

function humanizeEnum(value: string): string {
  const spaced = value.replace(/-/g, " ");

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Select options for a contract enum (tones, kinds, dynasties). */
export function enumOptions(values: readonly string[]): Option[] {
  return values.map((value) => ({ value, label: humanizeEnum(value) }));
}
