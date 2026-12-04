"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mediaUpdateSchema, wikiLinkSetSchema, type Suggestion } from "@srb/contracts";
import type { FormState } from "@/types/form";
import type { ActionState, Decision, DecisionOutcome } from "@/types/sync";
import { ApiRequestError, describeApiError } from "@/services/api/errors";
import { invalid, plural } from "@/services/forms/state";
import { friendlyError } from "@/services/forms/issues";
import { apiFieldErrors, validateCreate } from "@/services/forms/validate";
import { editHref, listHref } from "@/services/resources/meta";
import { acceptSuggestion, deleteWikiLink, rejectSuggestion, setWikiLink, startRun, updateMedia } from "@/services/sync/api";
import { isDraftResource } from "@/services/sync/draft";
import { isSyncEntityType } from "@/services/sync/entities";
import { isEntityId, isOpaqueId } from "@/services/sync/ids";
import { classifyDecisionError, decisionErrorMessage, shouldRefresh } from "@/services/sync/errors";
import { KIND_NOUNS } from "@/services/sync/format";
import { isUnresolvedWikipediaLink } from "@/services/sync/urls";

// Bound arguments come from the client, so every id is checked before it reaches an api path.

function rethrowUnlessApi(error: unknown): ApiRequestError {
  if (error instanceof ApiRequestError) {
    return error;
  }

  throw error;
}

function failed(message: string, fieldError?: string): ActionState {
  return { status: "error", message, fieldError };
}

// ---- sync runs --------------------------------------------------------------------------------

export async function startSyncAction(_previous: ActionState, _formData: FormData): Promise<ActionState> {
  try {
    await startRun();
  } catch (error) {
    const apiError = rethrowUnlessApi(error);
    refresh();
    return failed(apiError.code === "sync_running" ? "A sync is already running." : describeApiError(apiError));
  }

  refresh();
  return { status: "success", message: "Sync started." };
}

// ---- suggestions ------------------------------------------------------------------------------

function decidedHref(suggestion: Suggestion, entityId: string | null): string | null {
  const id = entityId ?? suggestion.entityId;

  return id ? editHref(suggestion.entityType, id) : null;
}

function successMessage(suggestion: Suggestion, decision: Decision): string {
  const kind = KIND_NOUNS[suggestion.kind];

  return decision === "accept" ? `Accepted the ${kind} suggestion.` : `Rejected the ${kind} suggestion. It won't be suggested again.`;
}

/** Accept (link, field, event) or reject (any kind) from the queue. Refreshes the page when the queue changed. */
export async function decideSuggestionAction(id: string, decision: Decision): Promise<DecisionOutcome> {
  if (!isOpaqueId(id) || (decision !== "accept" && decision !== "reject")) {
    return { ok: false, message: "Unknown suggestion.", entityHref: null };
  }

  try {
    const result = decision === "accept" ? await acceptSuggestion(id) : await rejectSuggestion(id);
    refresh();
    return { ok: true, message: successMessage(result.suggestion, decision), entityHref: decision === "accept" ? decidedHref(result.suggestion, result.entityId) : null };
  } catch (error) {
    const apiError = rethrowUnlessApi(error);
    const failure = classifyDecisionError(apiError);
    const refreshed = shouldRefresh(failure);

    if (refreshed) {
      refresh();
    }

    const message = decisionErrorMessage(failure, apiError);
    return { ok: false, message: refreshed ? `${message} The queue has been refreshed.` : message, entityHref: null };
  }
}

function acceptFailure(resource: Parameters<typeof apiFieldErrors>[0], error: ApiRequestError): FormState {
  const failure = classifyDecisionError(error);

  if (failure === "invalid" && error.issues.length > 0) {
    return invalid(apiFieldErrors(resource, error.issues), `The api rejected ${plural(error.issues.length, "field")}.`);
  }

  if (failure === "taken") {
    return invalid({ id: "This id is already taken. Choose another." }, decisionErrorMessage(failure, error));
  }

  return invalid({}, decisionErrorMessage(failure, error));
}

/**
 * Create form drafted from a suggestion: validated like a normal create, then sent to
 * POST /suggestions/:id/accept as `{ payload }`. Bound as `.bind(null, suggestionId, resource)`.
 */
export async function acceptCreateSuggestionAction(suggestionId: string, resource: string, _previous: FormState, formData: FormData): Promise<FormState> {
  if (!isOpaqueId(suggestionId) || !isDraftResource(resource)) {
    return invalid({}, "Unknown suggestion.");
  }

  const validated = validateCreate(resource, formData);

  if (!validated.ok) {
    return invalid(validated.fieldErrors);
  }

  let entityId: string | null;

  try {
    const result = await acceptSuggestion(suggestionId, { payload: validated.payload });
    entityId = result.entityId ?? validated.payload.id;
  } catch (error) {
    return acceptFailure(resource, rethrowUnlessApi(error));
  }

  revalidatePath(listHref(resource));
  revalidatePath("/suggestions");
  redirect(`${editHref(resource, entityId)}?saved=created`);
}

// ---- wiki links -------------------------------------------------------------------------------

function titleIssue(formData: FormData): { ok: true; title: string } | { ok: false; message: string } {
  const parsed = wikiLinkSetSchema.safeParse({ wikipediaTitle: formData.get("wikipediaTitle") ?? "" }, { error: friendlyError });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a Wikipedia title" };
  }

  if (isUnresolvedWikipediaLink(parsed.data.wikipediaTitle)) {
    return { ok: false, message: "Use an English Wikipedia article link (https://en.wikipedia.org/wiki/…) or type the title." };
  }

  return { ok: true, title: parsed.data.wikipediaTitle };
}

function linkFailure(error: ApiRequestError): ActionState {
  if (error.status === 400) {
    const issue = error.issues[0]?.message;
    return failed("Wikipedia couldn't resolve that title.", issue ?? error.message);
  }

  return failed(describeApiError(error));
}

/** PUT the link (method "admin", pinned). Bound as `.bind(null, entityType, entityId)`. */
export async function setWikiLinkAction(entityType: string, entityId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSyncEntityType(entityType) || !isEntityId(entityId)) {
    return failed("Unknown record.");
  }

  const title = titleIssue(formData);

  if (!title.ok) {
    return failed("Check the Wikipedia title.", title.message);
  }

  try {
    const link = await setWikiLink(entityType, entityId, { wikipediaTitle: title.title });
    refresh();
    return { status: "success", message: `Linked to “${link.wikipediaTitle}”.` };
  } catch (error) {
    return linkFailure(rethrowUnlessApi(error));
  }
}

/** DELETE the link; the next run may auto-match the record again. */
export async function unlinkWikiAction(entityType: string, entityId: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  if (!isSyncEntityType(entityType) || !isEntityId(entityId)) {
    return failed("Unknown record.");
  }

  try {
    await deleteWikiLink(entityType, entityId);
  } catch (error) {
    const apiError = rethrowUnlessApi(error);

    if (apiError.status !== 404) {
      return failed(describeApiError(apiError));
    }
  }

  refresh();
  return { status: "success", message: "Unlinked." };
}

// ---- media ------------------------------------------------------------------------------------

/** PATCH /media/:id { hidden }. Bound as `.bind(null, mediaId, hidden)`. */
export async function setMediaHiddenAction(mediaId: string, hidden: boolean, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  const body = mediaUpdateSchema.safeParse({ hidden });

  if (!isOpaqueId(mediaId) || !body.success) {
    return failed("Unknown image.");
  }

  try {
    await updateMedia(mediaId, body.data);
  } catch (error) {
    return failed(describeApiError(rethrowUnlessApi(error)));
  }

  refresh();
  return { status: "success", message: hidden ? "Image hidden." : "Image shown." };
}
