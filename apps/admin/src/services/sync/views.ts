import "server-only";
import { unstable_rethrow } from "next/navigation";
import { MAX_ENTITY_SOURCES, type Suggestion, type SyncEntityType, type SyncRun, type WikiLink } from "@srb/contracts";
import type { DraftResource, FormModel } from "@/types/resource";
import type { EntitySyncData, SuggestionCard, SuggestionFilters, SyncSummary, WikiPanelData } from "@/types/sync";
import { ApiRequestError, describeApiError } from "@/services/api/errors";
import { load } from "@/services/api/load";
import { type LabelLookup } from "@/services/resources/references";
import { loadLabelLookup } from "@/services/resources/views";
import { getSuggestion, getWikiLink, listMedia, listRuns, listSuggestions } from "@/services/sync/api";
import { draftModel, isDraftResource } from "@/services/sync/draft";
import { isUnavailable } from "@/services/sync/errors";
import { queueHref, toListQuery } from "@/services/sync/params";
import { referencedResources, toMediaViews, toSuggestionCard, toWikiLinkView } from "@/services/sync/present";
import { latestScopedRun, toEntityRunView, toSourceItem } from "@/services/sync/sourcePresent";
import { listEntityRuns, listEntitySources } from "@/services/sync/sources";

export const UNAVAILABLE_MESSAGE = "Wikipedia data is unavailable: this api doesn't serve the sync endpoints yet.";

/** Pending suggestions for the nav badge; null when the endpoint is missing or failing. */
export async function loadPendingTotal(): Promise<number | null> {
  try {
    const page = await listSuggestions({ status: "pending", limit: 1 });
    return typeof page?.pendingTotal === "number" ? page.pendingTotal : null;
  } catch (error) {
    // Only framework signals (the 401 → /login redirect, dynamic rendering) escape; any failure hides the badge.
    unstable_rethrow(error);
    return null;
  }
}

/** Last run and pending count for the dashboard card. Failures become a quiet "unavailable" card. */
export async function loadSyncSummary(): Promise<SyncSummary> {
  const [runs, page] = await Promise.all([load(listRuns()), load(listSuggestions({ status: "pending", limit: 1 }))]);

  if (!runs.ok) {
    return { available: false, message: isUnavailable(runs.error) ? UNAVAILABLE_MESSAGE : "Couldn't load the sync status." };
  }

  if (!page.ok) {
    return { available: false, message: isUnavailable(page.error) ? UNAVAILABLE_MESSAGE : "Couldn't load the sync status." };
  }

  return { available: true, lastRun: runs.data[0] ?? null, pendingTotal: page.data.pendingTotal };
}

export function isRunning(runs: SyncRun[]): boolean {
  return runs.some((run) => run.status === "running");
}

/** Best-effort entity labels: a failure falls back to showing ids. */
async function labelsFor(items: Suggestion[]): Promise<LabelLookup | null> {
  const resources = referencedResources(items);

  if (resources.length === 0) {
    return null;
  }

  const loaded = await load(loadLabelLookup(resources));

  return loaded.ok ? loaded.data : null;
}

export type QueueData = { cards: SuggestionCard[]; nextCursor: string | null; pendingTotal: number; runs: SyncRun[] };

/** One page of the review queue plus the runs list for the run filter. */
export async function loadQueue(filters: SuggestionFilters): Promise<QueueData> {
  const [page, runs] = await Promise.all([listSuggestions(toListQuery(filters)), load(listRuns())]);
  const lookup = await labelsFor(page.items);

  return {
    cards: page.items.map((item) => toSuggestionCard(item, lookup)),
    nextCursor: page.nextCursor,
    pendingTotal: page.pendingTotal,
    runs: runs.ok ? runs.data : [],
  };
}

async function loadLink(entityType: SyncEntityType, entityId: string): Promise<WikiLink | null> {
  try {
    return await getWikiLink(entityType, entityId);
  } catch (error) {
    // 404 here is the documented "not linked" answer.
    if (error instanceof ApiRequestError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

const PANEL_SUGGESTIONS = 10;

/**
 * Link, images and pending suggestions for one entity. The media and suggestion lists never 404 when
 * the feature is deployed, so a 404/501 from either (or 501 from the link) means "unavailable".
 */
export async function loadWikiPanel(entityType: SyncEntityType, entityId: string): Promise<WikiPanelData> {
  try {
    const [link, images, page] = await Promise.all([
      loadLink(entityType, entityId),
      listMedia(entityType, entityId),
      listSuggestions({ status: "pending", entityType, entityId, limit: PANEL_SUGGESTIONS }),
    ]);

    return {
      available: true,
      link: link ? toWikiLinkView(link) : null,
      images: toMediaViews(images),
      pending: page.items.map((item) => toSuggestionCard(item)),
      morePending: page.nextCursor !== null,
      queueHref: queueHref({ entityType, entityId }),
    };
  } catch (error) {
    if (isUnavailable(error)) {
      return { available: false };
    }

    throw error;
  }
}

export const ENTITY_SYNC_UNAVAILABLE = "Other sources and per-record sync are unavailable: this api doesn't serve them yet.";

/**
 * The record's extra sources and its latest per-record run, for the "Sources & sync" panel. Loaded
 * next to `loadWikiPanel` so an api without these endpoints still shows the Wikipedia link and images.
 */
export async function loadEntitySync(entityType: SyncEntityType, entityId: string, singular: string, now: number = Date.now()): Promise<EntitySyncData> {
  const loaded = await load(Promise.all([listEntitySources(entityType, entityId), listEntityRuns(entityType, entityId)]));

  if (!loaded.ok) {
    return isUnavailable(loaded.error)
      ? { available: false, tone: "info", message: ENTITY_SYNC_UNAVAILABLE }
      : { available: false, tone: "error", message: `Couldn't load the other sources. ${describeApiError(loaded.error)}` };
  }

  const [sources, runs] = loaded.data;
  const run = latestScopedRun(runs, entityType, entityId);

  return {
    available: true,
    sources: sources.map((source) => toSourceItem(source, now)),
    canAdd: sources.length < MAX_ENTITY_SOURCES,
    run: run ? toEntityRunView(run, singular) : null,
  };
}

/** One suggestion, or null on 404. */
async function loadSuggestion(id: string): Promise<Suggestion | null> {
  try {
    return await getSuggestion(id);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

export type CreateDraft = { suggestion: Extract<Suggestion, { kind: "create" }>; model: FormModel };

/** A pending create suggestion for this resource, as a prefilled form model; null when it is gone. */
export async function loadCreateDraft(resource: DraftResource, suggestionId: string): Promise<CreateDraft | null> {
  const suggestion = await loadSuggestion(suggestionId);

  if (!suggestion || suggestion.kind !== "create" || suggestion.status !== "pending" || suggestion.proposal.resource !== resource) {
    return null;
  }

  return { suggestion, model: draftModel(resource, suggestion.proposal.draft) };
}

/** What the create page shows for `?fromSuggestion=`. */
export type NewFormDraft =
  | { kind: "none" }
  | { kind: "draft"; suggestionId: string; card: SuggestionCard; model: FormModel }
  | { kind: "gone" }
  | { kind: "error"; message: string };

export async function loadNewFormDraft(resource: string, fromSuggestion: string | string[] | undefined): Promise<NewFormDraft> {
  if (typeof fromSuggestion !== "string" || fromSuggestion.length === 0 || !isDraftResource(resource)) {
    return { kind: "none" };
  }

  const loaded = await load(loadCreateDraft(resource, fromSuggestion));

  if (!loaded.ok) {
    return { kind: "error", message: isUnavailable(loaded.error) ? UNAVAILABLE_MESSAGE : describeApiError(loaded.error) };
  }

  if (!loaded.data) {
    return { kind: "gone" };
  }

  return { kind: "draft", suggestionId: loaded.data.suggestion.id, card: toSuggestionCard(loaded.data.suggestion), model: loaded.data.model };
}
