import type { Atlas, Battle } from "@/types/history";
import type { BattleDetailVM, BattleSectionKey } from "@/ui/battles/battle/Battle";
import { ringToPoints, toPercent } from "@/services/geo/projection";
import { battlesInReign, findEra, neighbourBattles, previousBorderEra, eraIndex, reignOfBattle } from "./selectors";

const SECTION_KEYS: BattleSectionKey[] = ["background", "course", "aftermath"];
const MINI_MAP_CITIES = ["belgrade", "nis", "skopje", "prizren", "dubrovnik", "thessaloniki", "smederevo", "krusevac", "ras"];

function borderFor(atlas: Atlas, battle: Battle): string {
  const era = findEra(atlas, battle.eraId);
  if (era?.border) {
    return ringToPoints(era.border);
  }
  return ringToPoints(previousBorderEra(atlas, eraIndex(atlas, battle.eraId))?.border);
}

export function battleDetail(atlas: Atlas, battle: Battle): BattleDetailVM {
  const era = findEra(atlas, battle.eraId);
  const reign = reignOfBattle(atlas, battle);
  const { prev, next } = neighbourBattles(atlas, battle);
  const hasCoords = battle.lon !== null && battle.lat !== null;
  return {
    id: battle.id,
    name: battle.name,
    dateLabel: battle.dateLabel,
    place: battle.place,
    tone: battle.tone,
    result: battle.result,
    serbianSide: battle.serbianSide,
    opponent: battle.opponent,
    summary: battle.summary,
    sections: SECTION_KEYS.flatMap((key) => (battle[key] ? [{ key, text: battle[key] }] : [])),
    facts: battle.facts,
    eraLabel: era ? `${era.name} · ${era.yearsLabel}` : "",
    map: hasCoords
      ? {
          ...toPercent(battle.lon!, battle.lat!),
          border: borderFor(atlas, battle),
          cities: atlas.cities.filter((c) => MINI_MAP_CITIES.includes(c.id)).map((c) => ({ id: c.id, name: c.name, ...toPercent(c.lon, c.lat) })),
        }
      : null,
    sameReign: reign ? battlesInReign(atlas, reign).filter((b) => b.id !== battle.id).map((b) => ({ id: b.id, year: b.year, name: b.name, tone: b.tone, result: b.result })) : [],
    prevId: prev.id,
    nextId: next.id,
  };
}
