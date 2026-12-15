import type { Atlas, Reign } from "@/types/history";
import { battlesInReign, findPerson, previousBorderEra } from "@/services/history/selectors";
import { reignNumber, roman } from "@/services/history/format";
import { ringToPoints, toPercent } from "@/services/geo/projection";
import { nameWidths, type Box, type Marker } from "@/services/geo/labels";
import { centuryTicks, eraWeights, yearToPercent } from "@/services/geo/timeline";
import type { RulerBand } from "@/ui/atlas/ruler/Ruler";
import type { StepVM } from "@/ui/atlas/steps/step/Step";
import type { MapCityVM, MapLabelVM, MapPinVM, MapPlaceVM, PlaceCardVM } from "@/ui/atlas/map/Map";
import { TONES } from "@/services/history/tone";
import { eraArms, personPortrait } from "@/services/history/media";
import { kosovoNote } from "@/services/history/kosovo";
import type { Locale } from "@/services/i18n/locales";
import { format, getMessages, type Messages } from "@/services/i18n/messages";

const SEA_LABELS: [keyof Messages["map"]["seas"], number, number][] = [["adriatic", 16.2, 42.6], ["ionian", 18.3, 39.0], ["aegean", 25.0, 39.4], ["black", 28.6, 43.0]];
const BASE_CITIES = ["belgrade", "nis", "skopje", "prizren", "dubrovnik", "thessaloniki"];
const RULER_WIDTH_PX = 880;

export function buildBands(atlas: Atlas, activeEra: number): RulerBand[] {
  const weights = eraWeights(atlas.eras);
  const sum = weights.reduce((a, b) => a + b, 0);
  return atlas.eras.map((e, i) => ({
    id: e.id,
    short: e.short,
    aria: `${e.name}, ${e.yearsLabel}`,
    weight: weights[i],
    active: i === activeEra,
    narrow: e.short.length * 7.5 + 14 > (weights[i] / sum) * RULER_WIDTH_PX,
  }));
}

export function buildRuler(atlas: Atlas, activeEra: number, reign: Reign) {
  return { bands: buildBands(atlas, activeEra), ticks: centuryTicks(atlas.eras), needle: yearToPercent(atlas.eras, reign.startYear) };
}

function reignYears(atlas: Atlas, reign: Reign): string {
  const ruler = reign.rulerId ? findPerson(atlas, reign.rulerId) : undefined;
  const base = reign.label ?? ruler?.reignLabel ?? "";
  return reign.note ? `${base} · ${reign.note}` : base;
}

export function buildSteps(atlas: Atlas, active: number, locale: Locale): StepVM[] {
  const realms = getMessages(locale).realms;
  const seenEras = new Set<string>();
  return atlas.reigns.map((reign, index) => {
    const era = atlas.eras.find((e) => e.id === reign.eraId)!;
    const isEraStart = !seenEras.has(era.id);
    seenEras.add(era.id);
    const ruler = reign.rulerId ? findPerson(atlas, reign.rulerId) : undefined;
    return {
      index,
      number: reignNumber(index),
      years: reignYears(atlas, reign),
      active: index === active,
      era: isEraStart
        ? { numeral: roman(era.sort + 1), yearsLabel: era.yearsLabel, name: era.name, summary: era.summary, events: era.events, emblem: TONES[reign.tone].emblem, realm: realms[reign.tone], arms: eraArms(atlas, era, locale) }
        : null,
      ruler: ruler ? { id: ruler.id, name: ruler.name, nameCyr: ruler.nameCyr, dynasty: ruler.dynasty, title: ruler.title, image: personPortrait(atlas, ruler, locale) } : null,
      title: ruler?.name ?? reign.title ?? era.name,
      text: ruler?.bio ?? reign.text ?? "",
      battles: battlesInReign(atlas, reign).map((b) => ({ id: b.id, year: b.year, name: b.name, tone: b.tone, result: b.result })),
      figures: reign.figures.map((id) => findPerson(atlas, id)).filter((p) => p !== undefined).map((p) => ({ id: p.id, name: p.name })),
    };
  });
}

function label(key: string, text: string, lon: number, lat: number): MapLabelVM {
  const { x, y } = toPercent(lon, lat);
  return { key, label: text, x, y };
}

export function buildMapLayers(atlas: Atlas, eraIdx: number, reign: Reign, highlight: string | null, locale: Locale) {
  const m = getMessages(locale).map;
  const era = atlas.eras[eraIdx];
  const cityIds = era.capital && !BASE_CITIES.includes(era.capital) ? [...BASE_CITIES, era.capital] : BASE_CITIES;
  const cities: MapCityVM[] = cityIds
    .map((id) => atlas.cities.find((c) => c.id === id))
    .filter((c) => c !== undefined)
    .map((c) => ({ ...label(c.id, c.name, c.lon, c.lat), capital: c.id === era.capital }));
  const pins: MapPinVM[] = battlesInReign(atlas, reign)
    .filter((b) => b.lon !== null && b.lat !== null)
    .map((b) => ({ id: b.id, label: `${b.year} · ${b.name}`, aria: format(m.openBattle, { name: b.name, date: b.dateLabel }), ...toPercent(b.lon!, b.lat!), highlighted: b.id === highlight }));
  const ruler = reign.rulerId ? findPerson(atlas, reign.rulerId) : undefined;
  return {
    era,
    arms: eraArms(atlas, era, locale),
    ghost: ringToPoints(previousBorderEra(atlas, eraIdx)?.border),
    kosovo: ringToPoints(era.kosovo),
    kosovoNote: era.kosovo ? kosovoNote(reign.startYear, m) : null,
    seaLabels: SEA_LABELS.map(([key, lon, lat]) => label(key, m.seas[key], lon, lat)),
    neighbors: era.neighbors.map((n) => label(`${era.id}-${n.label}`, n.label, n.lon, n.lat)),
    cities,
    pins,
    cityIds,
    yearsLabel: reign.label ?? ruler?.reignLabel ?? era.yearsLabel,
    caption: ruler ? `${ruler.name} · ${era.name}` : reign.title ?? era.name,
  };
}

const NEAR = 0.09;

function nearAnyCity(atlas: Atlas, lon: number, lat: number, cityIds: string[]): boolean {
  return cityIds.some((id) => {
    const c = atlas.cities.find((x) => x.id === id);
    return c ? Math.abs(c.lon - lon) < NEAR && Math.abs(c.lat - lat) < NEAR : false;
  });
}

export function visiblePlaces(atlas: Atlas, reign: Reign, cityIds: string[], selected: string | null): MapPlaceVM[] {
  return atlas.places
    .filter((p) => p.fromYear <= reign.endYear && p.toYear > reign.startYear)
    .filter((p) => !nearAnyCity(atlas, p.lon, p.lat, cityIds))
    .map((p) => ({ id: p.id, name: p.name, kind: p.kind, ...toPercent(p.lon, p.lat), selected: p.id === selected }));
}

function centred(width: number, top: number, bottom: number): Box {
  return { left: -width / 2, right: width / 2, top, bottom };
}

/** The on-screen map width from which each battle's and place's name has room. Boxes follow .citylbl, .pin and .poi in globals.css. */
export function nameRoom(cities: MapCityVM[], pins: MapPinVM[], places: MapPlaceVM[]): { pins: number[]; places: number[] } {
  const markers: Marker[] = [
    ...cities.map((c) => ({ x: c.x, y: c.y, icon: c.capital ? centred(c.label.length * 8.5, -46, 6) : centred(c.label.length * 7, -24, 4), name: null })),
    ...pins.map((p) => ({ x: p.x, y: p.y, icon: centred(44, -62, -18), name: { left: 12, right: 32 + p.label.length * 6.8, top: -53, bottom: -26 } })),
    ...places.map((p) => ({ x: p.x, y: p.y, icon: centred(28, -35, -7), name: centred(p.name.length * 6.6, -53, -36) })),
  ];
  const widths = nameWidths(markers);
  const firstPlace = cities.length + pins.length;
  return { pins: widths.slice(cities.length, firstPlace), places: widths.slice(firstPlace) };
}

export function placeCard(atlas: Atlas, id: string | null, locale: Locale): PlaceCardVM | null {
  const p = id ? atlas.places.find((x) => x.id === id) : undefined;
  if (!p) {
    return null;
  }
  const until = p.toYear >= 2026 ? getMessages(locale).map.today : String(p.toYear);
  return { id: p.id, name: p.name, kind: p.kind, years: `${p.fromYear} – ${until}`, description: p.description };
}
