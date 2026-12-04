import { RESOURCES, type Resource } from "@srb/contracts";

export type ResourceMeta = {
  label: string;
  singular: string;
  description: string;
  /** Reign ids are server-generated UUIDs; every other id is a client-chosen slug. */
  serverId: boolean;
  /** Has a public detail page at `/{resource}/{id}` on the site. */
  publicPage: boolean;
};

export const RESOURCE_META: Record<Resource, ResourceMeta> = {
  eras: { label: "Eras", singular: "era", description: "States and periods, with borders and events", serverId: false, publicPage: false },
  people: { label: "People", singular: "person", description: "Rulers and key figures", serverId: false, publicPage: true },
  battles: { label: "Battles", singular: "battle", description: "Battles and their outcomes", serverId: false, publicPage: true },
  reigns: { label: "Reigns", singular: "reign", description: "The ruler timeline, ordered by sort", serverId: true, publicPage: false },
  dynasties: { label: "Dynasties", singular: "dynasty", description: "Family trees by generation", serverId: false, publicPage: true },
  cities: { label: "Cities", singular: "city", description: "Capitals and map labels", serverId: false, publicPage: false },
  places: { label: "Places", singular: "place", description: "Monasteries, fortresses and sites", serverId: false, publicPage: false },
};

export function isResource(value: string): value is Resource {
  return (RESOURCES as readonly string[]).includes(value);
}

export function listHref(resource: Resource): string {
  return `/${resource}`;
}

export function editHref(resource: Resource, id: string): string {
  return `/${resource}/${encodeURIComponent(id)}`;
}

export function newHref(resource: Resource): string {
  return `/${resource}/new`;
}
