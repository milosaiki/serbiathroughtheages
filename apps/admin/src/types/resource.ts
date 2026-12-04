import type {
  Battle,
  BattleCreate,
  BattleUpdate,
  City,
  CityCreate,
  CityUpdate,
  DynastyCreate,
  DynastyTree,
  DynastyUpdate,
  Era,
  EraCreate,
  EraUpdate,
  Person,
  PersonCreate,
  PersonUpdate,
  Place,
  PlaceCreate,
  PlaceUpdate,
  Reign,
  ReignCreate,
  ReignUpdate,
  Resource,
} from "@srb/contracts";

export type EntityMap = {
  eras: Era;
  people: Person;
  battles: Battle;
  reigns: Reign;
  dynasties: DynastyTree;
  cities: City;
  places: Place;
};

export type CreateMap = {
  eras: EraCreate;
  people: PersonCreate;
  battles: BattleCreate;
  reigns: ReignCreate;
  dynasties: DynastyCreate;
  cities: CityCreate;
  places: PlaceCreate;
};

export type UpdateMap = {
  eras: EraUpdate;
  people: PersonUpdate;
  battles: BattleUpdate;
  reigns: ReignUpdate;
  dynasties: DynastyUpdate;
  cities: CityUpdate;
  places: PlaceUpdate;
};

export type FormMode = "create" | "update";

/** One option of a reference select (eras, people, cities). */
export type Option = { value: string; label: string };

export type ReferenceOptions = {
  eras: Option[];
  people: Option[];
  cities: Option[];
};

/** Resources a "create" suggestion can draft. Their create form may be prefilled with a partial entity. */
export type DraftResource = "people" | "battles" | "places";

/** Form defaults per resource: the stored entity, or (create from suggestion) a partial draft. */
type FormEntityMap = { [R in Resource]: R extends DraftResource ? Partial<EntityMap[R]> : EntityMap[R] };

/** The entity being edited, discriminated by resource. `entity` is null on a blank create. */
export type FormModel = {
  [R in Resource]: { resource: R; entity: FormEntityMap[R] | null };
}[Resource];

export type ColumnKind = "text" | "number" | "primary" | "tag";

export type Column = { key: string; label: string; kind: ColumnKind };

export type Cell = { text: string; variant?: string };

export type Row = { id: string; href: string; cells: Cell[]; search: string };

export type ListView = { columns: Column[]; rows: Row[] };

export type DashboardCard = {
  resource: Resource;
  label: string;
  description: string;
  singular: string;
  count: number | null;
  href: string;
  newHref: string;
};
