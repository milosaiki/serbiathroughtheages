// HTTP-level contract between api and its clients. See docs/api-contract.md.

export const API_VERSION_PREFIX = "/v1";

/** Admin CRUD resources: path segment under /v1/admin/. */
export const RESOURCES = ["eras", "people", "battles", "reigns", "dynasties", "cities", "places"] as const;
export type Resource = (typeof RESOURCES)[number];

export type AdminIdentity = { id: string; email: string };

/** POST /v1/auth/login response. */
export type AuthSession = {
  accessToken: string;
  /** ISO 8601 timestamp. */
  expiresAt: string;
  admin: AdminIdentity;
};

export type FieldIssue = { path: string; message: string };

/** Every non-2xx response body. */
export type ApiError = {
  statusCode: number;
  error: string;
  message: string;
  /** Present on 400 validation errors. */
  issues?: FieldIssue[];
  /** Present on 409 when a delete is blocked by references, e.g. ["battles:kosovo", "reigns:12"]. */
  references?: string[];
  /** Machine-readable reason where clients must branch on it (see API_ERROR_CODES). */
  code?: ApiErrorCode;
};

export const API_ERROR_CODES = [
  /** Suggestion accept: the entity changed since the suggestion was made; it is now superseded. */
  "suggestion_stale",
  /** Suggestion accept/reject: the suggestion was already decided. */
  "suggestion_not_pending",
  /** Create (incl. accepting a create suggestion): an entity with this id already exists. */
  "id_taken",
  /** Sync trigger (full or per-record): a run is already in progress. */
  "sync_running",
  /** Source create (global or per-record): that URL is already a source. */
  "source_exists",
  /** Per-record source create: the record already has MAX_ENTITY_SOURCES sources. */
  "source_limit",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Body the api POSTs to the web app's revalidation webhook. */
export type RevalidatePayload = { tags: string[] };

export const ATLAS_CACHE_TAG = "atlas";
export const REVALIDATE_SECRET_HEADER = "x-revalidate-secret";
