import "server-only";
import type {
  MediaImage,
  MediaUpdate,
  Suggestion,
  SuggestionAccept,
  SuggestionDecision,
  SuggestionListQuery,
  SuggestionPage,
  SyncEntityType,
  SyncRun,
  WikiLink,
  WikiLinkSet,
} from "@srb/contracts";
import { apiJson, apiVoid } from "@/services/api/client";
import { toQueryString } from "@/services/sync/params";

// Endpoints from docs/wiki-sync.md, all under /v1/admin.

function segment(value: string): string {
  return encodeURIComponent(value);
}

export function listRuns(): Promise<SyncRun[]> {
  return apiJson<SyncRun[]>("/admin/sync/runs");
}

export function getRun(id: string): Promise<SyncRun> {
  return apiJson<SyncRun>(`/admin/sync/runs/${segment(id)}`);
}

export function startRun(): Promise<SyncRun> {
  return apiJson<SyncRun>("/admin/sync/runs", { method: "POST" });
}

export function listSuggestions(query: Partial<SuggestionListQuery>): Promise<SuggestionPage> {
  return apiJson<SuggestionPage>(`/admin/suggestions${toQueryString(query)}`);
}

export function acceptSuggestion(id: string, body: SuggestionAccept = {}): Promise<SuggestionDecision> {
  return apiJson<SuggestionDecision>(`/admin/suggestions/${segment(id)}/accept`, { method: "POST", body });
}

export function rejectSuggestion(id: string): Promise<SuggestionDecision> {
  return apiJson<SuggestionDecision>(`/admin/suggestions/${segment(id)}/reject`, { method: "POST" });
}

export function getSuggestion(id: string): Promise<Suggestion> {
  return apiJson<Suggestion>(`/admin/suggestions/${segment(id)}`);
}

function linkPath(entityType: SyncEntityType, entityId: string): string {
  return `/admin/wiki-links/${segment(entityType)}/${segment(entityId)}`;
}

export function getWikiLink(entityType: SyncEntityType, entityId: string): Promise<WikiLink> {
  return apiJson<WikiLink>(linkPath(entityType, entityId));
}

export function setWikiLink(entityType: SyncEntityType, entityId: string, body: WikiLinkSet): Promise<WikiLink> {
  return apiJson<WikiLink>(linkPath(entityType, entityId), { method: "PUT", body });
}

export function deleteWikiLink(entityType: SyncEntityType, entityId: string): Promise<void> {
  return apiVoid(linkPath(entityType, entityId), { method: "DELETE" });
}

export function listMedia(entityType: SyncEntityType, entityId: string): Promise<MediaImage[]> {
  return apiJson<MediaImage[]>(`/admin/media/${segment(entityType)}/${segment(entityId)}`);
}

export function updateMedia(id: string, body: MediaUpdate): Promise<MediaImage> {
  return apiJson<MediaImage>(`/admin/media/${segment(id)}`, { method: "PATCH", body });
}
