import type { Atlas, AtlasImage, Battle, Era, MediaRole, Person, PersonBattle, Reign, SyncEntityType } from "@/types/history";

export function byYear(a: Battle, b: Battle): number {
  return a.year - b.year;
}

export function findPerson(atlas: Atlas, id: string): Person | undefined {
  return atlas.people.find((p) => p.id === id);
}

export function findBattle(atlas: Atlas, id: string): Battle | undefined {
  return atlas.battles.find((b) => b.id === id);
}

export function findEra(atlas: Atlas, id: string): Era | undefined {
  return atlas.eras.find((e) => e.id === id);
}

export function eraIndex(atlas: Atlas, id: string): number {
  return atlas.eras.findIndex((e) => e.id === id);
}

export function battlesInReign(atlas: Atlas, reign: Reign): Battle[] {
  return atlas.battles.filter((b) => b.eraId === reign.eraId && b.year >= reign.startYear && b.year <= reign.endYear).sort(byYear);
}

export function reignOfBattle(atlas: Atlas, battle: Battle): Reign | undefined {
  const matches = atlas.reigns.filter((r) => r.eraId === battle.eraId && battle.year >= r.startYear && battle.year <= r.endYear);
  return matches.find((r) => r.rulerId) ?? matches[0];
}

function ruledDuring(person: Person, battle: Battle): boolean {
  if (battle.notUnderRule) {
    return false;
  }
  return person.reignRanges.some(([from, to]) => battle.year >= from && battle.year <= to);
}

export function battlesForPerson(atlas: Atlas, person: Person): PersonBattle[] {
  const result: PersonBattle[] = [];
  for (const battle of [...atlas.battles].sort(byYear)) {
    if (battle.participants.includes(person.id)) {
      result.push({ battle, role: "fought" });
      continue;
    }
    if (ruledDuring(person, battle)) {
      result.push({ battle, role: "rule" });
    }
  }
  return result;
}

export function previousBorderEra(atlas: Atlas, index: number): Era | undefined {
  for (let i = index - 1; i >= 0; i--) {
    if (atlas.eras[i].border) {
      return atlas.eras[i];
    }
  }
  return undefined;
}

export function firstReignOfEra(atlas: Atlas, eraId: string): number {
  return atlas.reigns.findIndex((r) => r.eraId === eraId);
}

export function dynastyOfPerson(atlas: Atlas, personId: string): string | undefined {
  const tree = atlas.dynasties.find((d) => d.generations.some((g) => g.some((grp) => grp.people.includes(personId))));
  return tree?.id;
}

export function neighbourBattles(atlas: Atlas, battle: Battle): { prev: Battle; next: Battle } {
  const sorted = [...atlas.battles].sort(byYear);
  const i = sorted.findIndex((b) => b.id === battle.id);
  return { prev: sorted[(i - 1 + sorted.length) % sorted.length], next: sorted[(i + 1) % sorted.length] };
}

// Images are looked up per (entityType, entityId, role) on every step render, so the list is indexed
// once per atlas payload. The index is derived data: the lookup stays pure.
const imageIndexes = new WeakMap<AtlasImage[], Map<string, AtlasImage>>();

function imageKey(entityType: SyncEntityType, entityId: string, role: MediaRole): string {
  return `${entityType}|${entityId}|${role}`;
}

function imageIndex(images: AtlasImage[]): Map<string, AtlasImage> {
  const cached = imageIndexes.get(images);
  if (cached) {
    return cached;
  }
  const index = new Map<string, AtlasImage>();
  for (const image of images) {
    const key = imageKey(image.entityType, image.entityId, image.role);
    if (!index.has(key)) {
      index.set(key, image);
    }
  }
  imageIndexes.set(images, index);
  return index;
}

/** The record's visible Commons image for a role (at most one exists). */
export function findImage(atlas: Atlas, entityType: SyncEntityType, entityId: string, role: MediaRole): AtlasImage | undefined {
  return imageIndex(atlas.images).get(imageKey(entityType, entityId, role));
}
