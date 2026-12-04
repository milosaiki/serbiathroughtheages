import type { Battle, City, DynastyTree, Era, Person, Place, Reign, Resource } from "@srb/contracts";
import type { Cell, Column, EntityMap, ListView, Row } from "@/types/resource";
import { editHref } from "@/services/resources/meta";
import { reignName, yearRange } from "@/services/resources/labels";

export type Lookups = {
  eras: ReadonlyMap<string, string>;
  people: ReadonlyMap<string, string>;
  cities: ReadonlyMap<string, string>;
};

export const EMPTY_LOOKUPS: Lookups = { eras: new Map(), people: new Map(), cities: new Map() };

type Table<T> = { columns: Column[]; cells: (entity: T, lookups: Lookups) => Cell[] };

const DASH = "—";

function text(value: string | number | null | undefined): Cell {
  return { text: value === null || value === undefined || value === "" ? DASH : String(value) };
}

function tag(value: string, variant: string = "neutral"): Cell {
  return { text: value, variant };
}

function coords(lon: number | null, lat: number | null): Cell {
  return lon === null || lat === null ? text(null) : text(`${lon}, ${lat}`);
}

type Tables = { [R in Resource]: Table<EntityMap[R]> };

const TABLES: Tables = {
  eras: {
    columns: [
      { key: "sort", label: "Sort", kind: "number" },
      { key: "name", label: "Name", kind: "primary" },
      { key: "years", label: "Years", kind: "text" },
      { key: "capital", label: "Capital", kind: "text" },
    ],
    cells: (era: Era, lookups) => [
      text(era.sort),
      text(era.name),
      text(era.yearsLabel),
      text(era.capital ? (lookups.cities.get(era.capital) ?? era.capital) : null),
    ],
  },
  people: {
    columns: [
      { key: "name", label: "Name", kind: "primary" },
      { key: "nameCyr", label: "Cyrillic", kind: "text" },
      { key: "title", label: "Title", kind: "text" },
      { key: "dynasty", label: "Dynasty", kind: "tag" },
      { key: "reign", label: "Reign", kind: "text" },
    ],
    cells: (person: Person) => [text(person.name), text(person.nameCyr), text(person.title), tag(person.dynasty), text(person.reignLabel)],
  },
  battles: {
    columns: [
      { key: "year", label: "Year", kind: "number" },
      { key: "name", label: "Name", kind: "primary" },
      { key: "era", label: "Era", kind: "text" },
      { key: "tone", label: "Outcome", kind: "tag" },
    ],
    cells: (battle: Battle, lookups) => [text(battle.year), text(battle.name), text(lookups.eras.get(battle.eraId) ?? battle.eraId), tag(battle.tone, battle.tone)],
  },
  reigns: {
    columns: [
      { key: "sort", label: "Sort", kind: "number" },
      { key: "years", label: "Years", kind: "text" },
      { key: "ruler", label: "Ruler or title", kind: "primary" },
      { key: "era", label: "Era", kind: "text" },
      { key: "tone", label: "Tone", kind: "tag" },
    ],
    cells: (reign: Reign, lookups) => [
      text(reign.sort),
      text(reign.label ?? yearRange(reign.startYear, reign.endYear)),
      text(reignName(reign, lookups.people)),
      text(lookups.eras.get(reign.eraId) ?? reign.eraId),
      tag(reign.tone),
    ],
  },
  dynasties: {
    columns: [
      { key: "sort", label: "Sort", kind: "number" },
      { key: "name", label: "Name", kind: "primary" },
      { key: "span", label: "Span", kind: "text" },
      { key: "generations", label: "Generations", kind: "number" },
    ],
    cells: (dynasty: DynastyTree) => [text(dynasty.sort), text(dynasty.name), text(dynasty.span), text(dynasty.generations.length)],
  },
  cities: {
    columns: [
      { key: "name", label: "Name", kind: "primary" },
      { key: "id", label: "Id", kind: "text" },
      { key: "coords", label: "Lon, lat", kind: "text" },
    ],
    cells: (city: City) => [text(city.name), text(city.id), coords(city.lon, city.lat)],
  },
  places: {
    columns: [
      { key: "name", label: "Name", kind: "primary" },
      { key: "kind", label: "Kind", kind: "tag" },
      { key: "years", label: "Years", kind: "text" },
      { key: "coords", label: "Lon, lat", kind: "text" },
    ],
    cells: (place: Place) => [text(place.name), tag(place.kind), text(yearRange(place.fromYear, place.toYear)), coords(place.lon, place.lat)],
  },
};

function toRow<T extends { id: string }>(resource: Resource, entity: T, cells: Cell[]): Row {
  const search = [entity.id, ...cells.map((cell) => cell.text)].join(" ").toLowerCase();

  return { id: entity.id, href: editHref(resource, entity.id), cells, search };
}

/** Table view model for a resource list: columns plus pre-rendered cells and a search string per row. */
export function buildListView<R extends Resource>(resource: R, items: EntityMap[R][], lookups: Lookups = EMPTY_LOOKUPS): ListView {
  const table: Table<EntityMap[R]> = TABLES[resource];

  return { columns: table.columns, rows: items.map((item) => toRow(resource, item, table.cells(item, lookups))) };
}

/** Case-insensitive match on every whitespace-separated term. */
export function filterRows(rows: Row[], query: string): Row[] {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 0);

  if (terms.length === 0) {
    return rows;
  }

  return rows.filter((row) => terms.every((term) => row.search.includes(term)));
}
