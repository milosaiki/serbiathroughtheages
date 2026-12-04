// Api failures specific to the sync endpoints, turned into plain-language messages.

import { ApiRequestError, describeApiError } from "@/services/api/errors";

/**
 * Why accepting or rejecting a suggestion failed.
 * - stale: 409, the entity changed since the suggestion was made (it is now "superseded").
 * - decided: 409, the suggestion is no longer pending (someone else decided it).
 * - taken: 409 on a create, the chosen id already exists.
 * - missing: 404, the suggestion (or its entity) is gone.
 * - invalid: 400, the payload failed validation.
 */
export type DecisionFailure = "stale" | "decided" | "taken" | "missing" | "invalid" | "other";

/** Maps the api's `code` (docs/wiki-sync.md); never the message text. */
export function classifyDecisionError(error: ApiRequestError): DecisionFailure {
  if (error.status === 404) {
    return "missing";
  }

  if (error.status === 400) {
    return "invalid";
  }

  switch (error.code) {
    case "suggestion_stale":
      return "stale";
    case "suggestion_not_pending":
      return "decided";
    case "id_taken":
      return "taken";
    default:
      return "other";
  }
}

const MESSAGES: Record<Exclude<DecisionFailure, "invalid" | "other">, string> = {
  stale: "This suggestion is out of date: the record changed after it was made, so it was set aside.",
  decided: "This suggestion was already decided, probably in another tab.",
  taken: "A record with this id already exists. Choose another id.",
  missing: "This suggestion no longer exists.",
};

export function decisionErrorMessage(failure: DecisionFailure, error: ApiRequestError): string {
  if (failure === "invalid" || failure === "other") {
    return describeApiError(error);
  }

  return MESSAGES[failure];
}

/** The queue changed under us, so the page should be re-rendered. */
export function shouldRefresh(failure: DecisionFailure): boolean {
  return failure === "stale" || failure === "decided" || failure === "missing";
}

/** 404/501 on a list endpoint: the sync api is not deployed (yet). */
export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiRequestError && (error.status === 404 || error.status === 501);
}

// ---- sources and per-record sync -------------------------------------------------------------

export const SOURCE_EXISTS_MESSAGE = "That URL is already a source.";
export const SOURCE_LIMIT_MESSAGE = "A record can have at most 10 sources.";
export const SYNC_RUNNING_MESSAGE = "A sync is already running. Try again when it finishes.";

/** Why a source mutation or a per-record sync failed: a form-level message plus errors per form field. */
export type SourceFailure = { message: string; fieldErrors: Record<string, string> };

/** Contract body keys (`url`, `label`) → the names of the inputs that edit them. */
export type SourceFieldNames = { url: string; label: string };

function apiIssueErrors(error: ApiRequestError, names: SourceFieldNames): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = issue.path === "url" ? names.url : issue.path === "label" ? names.label : null;

    if (key && !(key in errors)) {
      errors[key] = issue.message;
    }
  }

  return errors;
}

/** Maps the api's `code` (never the message text) to the copy the source forms and the sync button show. */
export function sourceFailure(error: ApiRequestError, names: SourceFieldNames): SourceFailure {
  switch (error.code) {
    case "source_exists":
      return { message: SOURCE_EXISTS_MESSAGE, fieldErrors: { [names.url]: SOURCE_EXISTS_MESSAGE } };
    case "source_limit":
      return { message: SOURCE_LIMIT_MESSAGE, fieldErrors: {} };
    case "sync_running":
      return { message: SYNC_RUNNING_MESSAGE, fieldErrors: {} };
  }

  if (error.status === 400) {
    const fieldErrors = apiIssueErrors(error, names);
    return { message: Object.keys(fieldErrors).length > 0 ? "Check the highlighted field." : describeApiError(error), fieldErrors };
  }

  if (error.status === 404) {
    return { message: "That record or source no longer exists. Reload the page.", fieldErrors: {} };
  }

  return { message: describeApiError(error), fieldErrors: {} };
}
