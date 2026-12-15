// Row <-> contract mapping for the seven content tables, plus the canonical list order.
// Shared by the content repository, the atlas reader and the seed script so there is one mapping.
import type {
  Battle,
  City,
  DynastyTree,
  Era,
  Person,
  Place,
  Reign,
} from '@srb/contracts';
import {
  Prisma,
  type Battle as BattleRow,
  type City as CityRow,
  type Dynasty as DynastyRow,
  type Era as EraRow,
  type Person as PersonRow,
  type Place as PlaceRow,
  type Reign as ReignRow,
} from '../../generated/prisma/client.js';

/**
 * jsonb columns are only ever written from values that passed the shared zod schemas,
 * so reading them back as the contract type is a trusted narrowing, kept in this one place.
 */
function fromJson<T>(value: Prisma.JsonValue): T {
  return value as unknown as T;
}

function nullableJson(
  value: Prisma.InputJsonValue | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value ?? Prisma.DbNull;
}

// --- Canonical order (same for the atlas and the admin lists) ---------------------------------

export const ORDER = {
  eras: [{ sort: 'asc' }] satisfies Prisma.EraOrderByWithRelationInput[],
  people: [{ id: 'asc' }] satisfies Prisma.PersonOrderByWithRelationInput[],
  battles: [
    { year: 'asc' },
    { id: 'asc' },
  ] satisfies Prisma.BattleOrderByWithRelationInput[],
  reigns: [{ sort: 'asc' }] satisfies Prisma.ReignOrderByWithRelationInput[],
  dynasties: [
    { sort: 'asc' },
  ] satisfies Prisma.DynastyOrderByWithRelationInput[],
  cities: [{ id: 'asc' }] satisfies Prisma.CityOrderByWithRelationInput[],
  places: [
    { fromYear: 'asc' },
    { id: 'asc' },
  ] satisfies Prisma.PlaceOrderByWithRelationInput[],
};

// --- Row -> contract ---------------------------------------------------------------------------

export function toEra(r: EraRow): Era {
  return {
    id: r.id,
    sort: r.sort,
    short: r.short,
    name: r.name,
    yearsLabel: r.yearsLabel,
    startYear: r.startYear,
    endYear: r.endYear,
    capital: r.capitalId,
    peopleLabel: r.peopleLabel,
    summary: r.summary,
    border: r.border === null ? null : fromJson<Era['border']>(r.border),
    kosovo: r.kosovo === null ? null : fromJson<Era['kosovo']>(r.kosovo),
    neighbors: fromJson<Era['neighbors']>(r.neighbors),
    events: fromJson<Era['events']>(r.events),
    translations: fromJson<Era['translations']>(r.translations),
  };
}

export function toPerson(r: PersonRow): Person {
  return {
    id: r.id,
    name: r.name,
    nameCyr: r.nameCyr,
    title: r.title,
    reignLabel: r.reignLabel,
    reignRanges: fromJson<Person['reignRanges']>(r.reignRanges),
    life: r.life,
    dynasty: r.dynasty as Person['dynasty'],
    bio: r.bio,
    facts: r.facts,
    relations: fromJson<Person['relations']>(r.relations),
    translations: fromJson<Person['translations']>(r.translations),
  };
}

export function toBattle(r: BattleRow): Battle {
  return {
    id: r.id,
    eraId: r.eraId,
    year: r.year,
    dateLabel: r.dateLabel,
    name: r.name,
    place: r.place,
    lon: r.lon,
    lat: r.lat,
    participants: r.participants,
    notUnderRule: r.notUnderRule,
    tone: r.tone as Battle['tone'],
    result: r.result,
    serbianSide: r.serbianSide,
    opponent: r.opponent,
    summary: r.summary,
    background: r.background,
    course: r.course,
    aftermath: r.aftermath,
    facts: r.facts,
    translations: fromJson<Battle['translations']>(r.translations),
  };
}

export function toReign(r: ReignRow): Reign {
  return {
    id: r.id,
    sort: r.sort,
    eraId: r.eraId,
    rulerId: r.rulerId,
    startYear: r.startYear,
    endYear: r.endYear,
    label: r.label,
    note: r.note,
    title: r.title,
    text: r.text,
    figures: r.figures,
    tone: r.tone as Reign['tone'],
    translations: fromJson<Reign['translations']>(r.translations),
  };
}

export function toDynasty(r: DynastyRow): DynastyTree {
  return {
    id: r.id,
    sort: r.sort,
    label: r.label,
    span: r.span,
    name: r.name,
    note: r.note,
    generations: fromJson<DynastyTree['generations']>(r.generations),
    translations: fromJson<DynastyTree['translations']>(r.translations),
  };
}

export function toCity(r: CityRow): City {
  return {
    id: r.id,
    name: r.name,
    lon: r.lon,
    lat: r.lat,
    translations: fromJson<City['translations']>(r.translations),
  };
}

export function toPlace(r: PlaceRow): Place {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind as Place['kind'],
    lon: r.lon,
    lat: r.lat,
    fromYear: r.fromYear,
    toYear: r.toYear,
    description: r.description,
    translations: fromJson<Place['translations']>(r.translations),
  };
}

// --- Contract -> columns (everything except the id) -------------------------------------------
// `translations` left undefined (a client that does not send them) keeps the stored value on update.

export function eraColumns(e: Omit<Era, 'id'>) {
  return {
    sort: e.sort,
    short: e.short,
    name: e.name,
    yearsLabel: e.yearsLabel,
    startYear: e.startYear,
    endYear: e.endYear,
    capitalId: e.capital,
    peopleLabel: e.peopleLabel,
    summary: e.summary,
    border: nullableJson(e.border),
    kosovo: nullableJson(e.kosovo),
    neighbors: e.neighbors,
    events: e.events,
    translations: e.translations,
  } satisfies Omit<Prisma.EraUncheckedCreateInput, 'id'>;
}

export function personColumns(p: Omit<Person, 'id'>) {
  return {
    name: p.name,
    nameCyr: p.nameCyr,
    title: p.title,
    reignLabel: p.reignLabel,
    reignRanges: p.reignRanges,
    life: p.life,
    dynasty: p.dynasty,
    bio: p.bio,
    facts: p.facts,
    relations: p.relations,
    translations: p.translations,
  } satisfies Omit<Prisma.PersonUncheckedCreateInput, 'id'>;
}

export function battleColumns(b: Omit<Battle, 'id'>) {
  return {
    eraId: b.eraId,
    year: b.year,
    dateLabel: b.dateLabel,
    name: b.name,
    place: b.place,
    lon: b.lon,
    lat: b.lat,
    participants: b.participants,
    notUnderRule: b.notUnderRule,
    tone: b.tone,
    result: b.result,
    serbianSide: b.serbianSide,
    opponent: b.opponent,
    summary: b.summary,
    background: b.background,
    course: b.course,
    aftermath: b.aftermath,
    facts: b.facts,
    translations: b.translations,
  } satisfies Omit<Prisma.BattleUncheckedCreateInput, 'id'>;
}

export function reignColumns(r: Omit<Reign, 'id'>) {
  return {
    sort: r.sort,
    eraId: r.eraId,
    rulerId: r.rulerId,
    startYear: r.startYear,
    endYear: r.endYear,
    label: r.label,
    note: r.note,
    title: r.title,
    text: r.text,
    figures: r.figures,
    tone: r.tone,
    translations: r.translations,
  } satisfies Omit<Prisma.ReignUncheckedCreateInput, 'id'>;
}

export function dynastyColumns(d: Omit<DynastyTree, 'id'>) {
  return {
    sort: d.sort,
    label: d.label,
    span: d.span,
    name: d.name,
    note: d.note,
    generations: d.generations,
    translations: d.translations,
  } satisfies Omit<Prisma.DynastyUncheckedCreateInput, 'id'>;
}

export function cityColumns(c: Omit<City, 'id'>) {
  return {
    name: c.name,
    lon: c.lon,
    lat: c.lat,
    translations: c.translations,
  } satisfies Omit<
    Prisma.CityUncheckedCreateInput,
    'id'
  >;
}

export function placeColumns(p: Omit<Place, 'id'>) {
  return {
    name: p.name,
    kind: p.kind,
    lon: p.lon,
    lat: p.lat,
    fromYear: p.fromYear,
    toYear: p.toYear,
    description: p.description,
    translations: p.translations,
  } satisfies Omit<Prisma.PlaceUncheckedCreateInput, 'id'>;
}
