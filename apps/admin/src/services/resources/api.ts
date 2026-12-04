import "server-only";
import type { Resource } from "@srb/contracts";
import type { CreateMap, EntityMap, UpdateMap } from "@/types/resource";
import { apiJson, apiVoid } from "@/services/api/client";

function path(resource: Resource, id?: string): string {
  const base = `/admin/${resource}`;

  return id === undefined ? base : `${base}/${encodeURIComponent(id)}`;
}

export function listResource<R extends Resource>(resource: R): Promise<EntityMap[R][]> {
  return apiJson<EntityMap[R][]>(path(resource));
}

export function getResource<R extends Resource>(resource: R, id: string): Promise<EntityMap[R]> {
  return apiJson<EntityMap[R]>(path(resource, id));
}

export function createResource<R extends Resource>(resource: R, body: CreateMap[R]): Promise<EntityMap[R]> {
  return apiJson<EntityMap[R]>(path(resource), { method: "POST", body });
}

export function updateResource<R extends Resource>(resource: R, id: string, body: UpdateMap[R]): Promise<EntityMap[R]> {
  return apiJson<EntityMap[R]>(path(resource, id), { method: "PUT", body });
}

export function deleteResource(resource: Resource, id: string): Promise<void> {
  return apiVoid(path(resource, id), { method: "DELETE" });
}
