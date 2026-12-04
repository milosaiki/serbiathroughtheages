import "server-only";
import type { EntitySource, EntitySourceCreate, SyncEntityType, SyncRun, SyncSource, SyncSourceCreate, SyncSourceUpdate } from "@srb/contracts";
import { apiJson, apiVoid } from "@/services/api/client";

// Sources and per-record sync, all under /v1/admin (docs/superpowers/specs/2026-11-15-sources-and-entity-sync-design.md).

function segment(value: string): string {
  return encodeURIComponent(value);
}

// ---- global sources ---------------------------------------------------------------------------

export function listSyncSources(): Promise<SyncSource[]> {
  return apiJson<SyncSource[]>("/admin/sync/sources");
}

/** 409 `source_exists` on a duplicate URL. */
export function createSyncSource(body: SyncSourceCreate): Promise<SyncSource> {
  return apiJson<SyncSource>("/admin/sync/sources", { method: "POST", body });
}

export function updateSyncSource(id: string, body: SyncSourceUpdate): Promise<SyncSource> {
  return apiJson<SyncSource>(`/admin/sync/sources/${segment(id)}`, { method: "PATCH", body });
}

export function deleteSyncSource(id: string): Promise<void> {
  return apiVoid(`/admin/sync/sources/${segment(id)}`, { method: "DELETE" });
}

// ---- per-record sources -----------------------------------------------------------------------

function entitySourcesPath(entityType: SyncEntityType, entityId: string): string {
  return `/admin/entity-sources/${segment(entityType)}/${segment(entityId)}`;
}

export function listEntitySources(entityType: SyncEntityType, entityId: string): Promise<EntitySource[]> {
  return apiJson<EntitySource[]>(entitySourcesPath(entityType, entityId));
}

/** 409 `source_exists` when the record already has the URL; 400 `source_limit` at 10 sources. */
export function createEntitySource(entityType: SyncEntityType, entityId: string, body: EntitySourceCreate): Promise<EntitySource> {
  return apiJson<EntitySource>(entitySourcesPath(entityType, entityId), { method: "POST", body });
}

export function deleteEntitySource(entityType: SyncEntityType, entityId: string, id: string): Promise<void> {
  return apiVoid(`${entitySourcesPath(entityType, entityId)}/${segment(id)}`, { method: "DELETE" });
}

// ---- per-record sync --------------------------------------------------------------------------

/** 202 with the new `running` run; 409 `sync_running` while any run is active; 404 for an unknown record. */
export function syncEntity(entityType: SyncEntityType, entityId: string): Promise<SyncRun> {
  return apiJson<SyncRun>(`/admin/sync/entities/${segment(entityType)}/${segment(entityId)}`, { method: "POST" });
}

/** Runs scoped to one record, newest first. */
export function listEntityRuns(entityType: SyncEntityType, entityId: string): Promise<SyncRun[]> {
  const query = new URLSearchParams({ entityType, entityId });

  return apiJson<SyncRun[]>(`/admin/sync/runs?${query.toString()}`);
}
