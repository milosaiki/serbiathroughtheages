// Review-queue filters live in the URL. Each param is validated on its own with the shared
// query schema's field definitions, so one bad value drops that filter instead of the whole page.

import { suggestionListQuerySchema, type SuggestionListQuery } from "@srb/contracts";
import type { SuggestionFilters } from "@/types/sync";

export type RawSearchParams = Record<string, string | string[] | undefined>;

const SHAPE = suggestionListQuerySchema.shape;

export const QUEUE_PAGE_SIZE = 25;

function first(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();

  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function pick<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }, value: string | undefined): T | undefined {
  if (value === undefined) {
    return undefined;
  }

  const result = schema.safeParse(value);

  return result.success ? result.data : undefined;
}

/** URL search params → queue filters. Unknown or invalid values are ignored; status defaults to "pending". */
export function parseSuggestionParams(params: RawSearchParams): SuggestionFilters {
  return {
    status: pick(SHAPE.status, first(params.status)) ?? "pending",
    kind: pick(SHAPE.kind, first(params.kind)),
    entityType: pick(SHAPE.entityType, first(params.entityType)),
    entityId: pick(SHAPE.entityId, first(params.entityId)),
    runId: pick(SHAPE.runId, first(params.runId)),
    cursor: pick(SHAPE.cursor, first(params.cursor)),
  };
}

/** Filters → GET /suggestions query (the api applies its own defaults to anything omitted). */
export function toListQuery(filters: SuggestionFilters, limit: number = QUEUE_PAGE_SIZE): Partial<SuggestionListQuery> {
  const query: Partial<SuggestionListQuery> = { status: filters.status, limit };

  if (filters.kind) {
    query.kind = filters.kind;
  }

  if (filters.entityType) {
    query.entityType = filters.entityType;
  }

  if (filters.entityId) {
    query.entityId = filters.entityId;
  }

  if (filters.runId) {
    query.runId = filters.runId;
  }

  if (filters.cursor) {
    query.cursor = filters.cursor;
  }

  return query;
}

/** Query string for the api call, e.g. `?status=pending&limit=25`. */
export function toQueryString(query: Partial<SuggestionListQuery>): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value).length > 0) {
      params.set(key, String(value));
    }
  }

  const text = params.toString();

  return text.length > 0 ? `?${text}` : "";
}

/** Admin queue URL for a set of filters. Status "pending" is the default and stays out of the URL. */
export function queueHref(filters: Partial<SuggestionFilters>): string {
  const query: Partial<SuggestionListQuery> = { ...filters };

  if (query.status === "pending") {
    delete query.status;
  }

  return `/suggestions${toQueryString(query)}`;
}

/** Run ids are UUIDs (the shared query schema's `runId`). */
export function isRunId(value: string): boolean {
  return SHAPE.runId.safeParse(value).success;
}

/** True when any filter other than the default status is applied. */
export function hasFilters(filters: SuggestionFilters): boolean {
  return filters.status !== "pending" || Boolean(filters.kind || filters.entityType || filters.entityId || filters.runId);
}
