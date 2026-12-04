import "server-only";
import { RESOURCES, type Resource } from "@srb/contracts";
import type { DashboardCard, EntityMap, FormModel, ListView, Option, ReferenceOptions } from "@/types/resource";
import { getResource, listResource } from "@/services/resources/api";
import { type Lookups, buildListView } from "@/services/resources/rows";
import { entityLabel, nameMap, toOptions } from "@/services/resources/labels";
import { type LabelLookup } from "@/services/resources/references";
import { load } from "@/services/api/load";
import { RESOURCE_META, listHref, newHref } from "@/services/resources/meta";

type Needs = { eras: boolean; people: boolean; cities: boolean };

const LIST_NEEDS: Record<Resource, Needs> = {
  eras: { eras: false, people: false, cities: true },
  people: { eras: false, people: false, cities: false },
  battles: { eras: true, people: false, cities: false },
  reigns: { eras: true, people: true, cities: false },
  dynasties: { eras: false, people: false, cities: false },
  cities: { eras: false, people: false, cities: false },
  places: { eras: false, people: false, cities: false },
};

const FORM_NEEDS: Record<Resource, Needs> = {
  eras: { eras: false, people: false, cities: true },
  people: { eras: false, people: true, cities: false },
  battles: { eras: true, people: true, cities: false },
  reigns: { eras: true, people: true, cities: false },
  dynasties: { eras: false, people: true, cities: false },
  cities: { eras: false, people: false, cities: false },
  places: { eras: false, people: false, cities: false },
};

async function maybeList<R extends Resource>(resource: R, needed: boolean): Promise<EntityMap[R][]> {
  return needed ? listResource(resource) : [];
}

type References = { eras: EntityMap["eras"][]; people: EntityMap["people"][]; cities: EntityMap["cities"][] };

async function loadReferences(needs: Needs): Promise<References> {
  const [eras, people, cities] = await Promise.all([
    maybeList("eras", needs.eras),
    maybeList("people", needs.people),
    maybeList("cities", needs.cities),
  ]);

  return { eras, people, cities };
}

function eraShortNames(eras: EntityMap["eras"][]): Map<string, string> {
  return new Map(eras.map((era) => [era.id, era.short]));
}

export async function loadListView<R extends Resource>(resource: R): Promise<ListView> {
  const [items, references] = await Promise.all([listResource(resource), loadReferences(LIST_NEEDS[resource])]);
  const lookups: Lookups = {
    eras: eraShortNames(references.eras),
    people: nameMap(references.people),
    cities: nameMap(references.cities),
  };

  return buildListView(resource, items, lookups);
}

export type FormView = { model: FormModel; options: ReferenceOptions; label: string | null };

function toModel<R extends Resource>(resource: R, entity: EntityMap[R] | null): FormModel {
  // Sound by construction: `resource` and `entity` are correlated through R.
  return { resource, entity } as FormModel;
}

function toReferenceOptions(references: References): ReferenceOptions {
  return {
    eras: references.eras.map((era): Option => ({ value: era.id, label: `${era.name} (${era.yearsLabel})` })),
    people: toOptions(references.people),
    cities: toOptions(references.cities),
  };
}

/** Entity (null for a new record) plus the select options its form needs. */
export async function loadFormView<R extends Resource>(resource: R, id: string | null): Promise<FormView> {
  const [entity, references] = await Promise.all([
    id === null ? Promise.resolve(null) : getResource(resource, id),
    loadReferences(FORM_NEEDS[resource]),
  ]);
  const label = entity === null ? null : entityLabel(resource, entity, nameMap(references.people));

  return { model: toModel(resource, entity), options: toReferenceOptions(references), label };
}

export type ResourceCount = { resource: Resource; count: number | null };

/** Item count per resource. A failing table shows as null; redirects (401) still propagate. */
export async function loadCounts(): Promise<ResourceCount[]> {
  const results = await Promise.all(RESOURCES.map((resource) => load(listResource(resource))));

  return RESOURCES.map((resource, index) => {
    const result = results[index];

    return { resource, count: result?.ok ? result.data.length : null };
  });
}

/** One card per resource for the dashboard. */
export async function loadDashboard(): Promise<DashboardCard[]> {
  const counts = await loadCounts();

  return counts.map(({ resource, count }) => ({
    resource,
    label: RESOURCE_META[resource].label,
    description: RESOURCE_META[resource].description,
    singular: RESOURCE_META[resource].singular,
    count,
    href: listHref(resource),
    newHref: newHref(resource),
  }));
}

/** Best-effort labels for 409 `references`: loads only the referenced tables (plus people for reign names). */
export async function loadLabelLookup(resources: Resource[]): Promise<LabelLookup> {
  const distinct = [...new Set(resources)];
  const [lists, people] = await Promise.all([
    Promise.all(distinct.map(async (resource) => ({ resource, items: await listResource(resource) }))),
    distinct.includes("reigns") ? listResource("people") : Promise.resolve([]),
  ]);
  const names = nameMap(people);

  return (resource, id) => {
    const entity = lists.find((list) => list.resource === resource)?.items.find((item) => item.id === id);

    return entity ? entityLabel(resource, entity, names) : undefined;
  };
}
