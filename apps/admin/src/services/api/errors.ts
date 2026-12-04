import { API_ERROR_CODES, type ApiErrorCode, type FieldIssue } from "@srb/contracts";

/** Typed failure of an api call. `status` is 0 when the api could not be reached at all. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly issues: FieldIssue[];
  readonly references: string[];
  /** Machine-readable reason (`ApiError.code`); null when absent or unknown. Branch on this, never on the message. */
  readonly code: ApiErrorCode | null;

  constructor(status: number, message: string, issues: FieldIssue[] = [], references: string[] = [], code: ApiErrorCode | null = null) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.issues = issues;
    this.references = references;
    this.code = code;
  }

  get isUnreachable(): boolean {
    return this.status === 0;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readIssue(value: unknown): FieldIssue | null {
  if (!isRecord(value)) {
    return null;
  }

  if (typeof value.message !== "string") {
    return null;
  }

  return { path: typeof value.path === "string" ? value.path : "", message: value.message };
}

function readIssues(value: unknown): FieldIssue[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map(readIssue).filter((issue): issue is FieldIssue => issue !== null);
}

function readStrings(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function readCode(value: unknown): ApiErrorCode | null {
  return typeof value === "string" && (API_ERROR_CODES as readonly string[]).includes(value) ? (value as ApiErrorCode) : null;
}

function readMessage(body: Record<string, unknown>, status: number): string {
  if (typeof body.message === "string" && body.message.length > 0) {
    return body.message;
  }

  if (Array.isArray(body.message)) {
    return readStrings(body.message).join("; ") || fallbackMessage(status);
  }

  return fallbackMessage(status);
}

export function fallbackMessage(status: number): string {
  if (status === 401) {
    return "Your session has expired. Sign in again.";
  }

  if (status === 404) {
    return "Not found";
  }

  if (status === 429) {
    return "Too many requests. Wait a minute and try again.";
  }

  if (status >= 500) {
    return "The api hit an internal error";
  }

  return `Request failed (${status})`;
}

/** Turns any non-2xx body into an ApiRequestError, tolerating bodies that are not `ApiError`-shaped. */
export function parseApiError(status: number, body: unknown): ApiRequestError {
  if (!isRecord(body)) {
    return new ApiRequestError(status, fallbackMessage(status));
  }

  return new ApiRequestError(status, readMessage(body, status), readIssues(body.issues), readStrings(body.references), readCode(body.code));
}

export function unreachableError(cause: unknown): ApiRequestError {
  const timedOut = cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError");
  const message = timedOut ? "The api did not respond in time." : "Could not reach the api. Check that it is running.";

  return new ApiRequestError(0, message);
}

/** Plain-language message for a failed request, for inline notices. */
export function describeApiError(error: ApiRequestError): string {
  if (error.isUnreachable) {
    return error.message;
  }

  if (error.status >= 500) {
    return "The api hit an internal error. Try again in a moment.";
  }

  return error.message;
}
