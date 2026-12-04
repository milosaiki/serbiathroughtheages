// The seven content resources, keyed by their URL segment. The entity shapes are the shared
// contract types (`@srb/contracts`), used here as the shared kernel between api, web and admin.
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
} from '@srb/contracts';

export type { Resource };

export type EntityMap = {
  eras: Era;
  people: Person;
  battles: Battle;
  reigns: Reign;
  dynasties: DynastyTree;
  cities: City;
  places: Place;
};

/** Create payloads: the client-chosen slug id is included, except for reigns (server UUID). */
export type CreateInputMap = {
  eras: EraCreate;
  people: PersonCreate;
  battles: BattleCreate;
  reigns: ReignCreate;
  dynasties: DynastyCreate;
  cities: CityCreate;
  places: PlaceCreate;
};

/** Full-replace payloads: never contain the id, which is immutable and comes from the URL. */
export type UpdateInputMap = {
  eras: EraUpdate;
  people: PersonUpdate;
  battles: BattleUpdate;
  reigns: ReignUpdate;
  dynasties: DynastyUpdate;
  cities: CityUpdate;
  places: PlaceUpdate;
};

export type Entity<R extends Resource> = EntityMap[R];
export type CreateInput<R extends Resource> = CreateInputMap[R];
export type UpdateInput<R extends Resource> = UpdateInputMap[R];

/** Resources that other resources point at by id. */
export type ReferenceTarget = 'eras' | 'people' | 'cities';

/** One outgoing id reference held by an entity, with the dotted field path it lives at. */
export type OutboundReference = {
  path: string;
  target: ReferenceTarget;
  id: string;
};
