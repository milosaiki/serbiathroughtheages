// Contract objects → display-ready view models. Pure. Every URL passes a guard from urls.ts here,
// so views never see an unchecked href or src; every other string stays plain text.

import { MEDIA_ROLES, SUGGESTION_KINDS, SUGGESTION_STATUSES, SYNC_ENTITY_TYPES, type ItemProposal, type MediaImage, type MediaRole, type Resource, type Suggestion, type SyncRun, type SyncRunScope, type WikiLink } from "@srb/contracts";
import type { Detail, EntityRef, FilterOptions, MediaView, RunRow, RunScopeView, SuggestionBody, SuggestionCard, WikiLinkView } from "@/types/sync";
import type { DraftResource } from "@/types/resource";
import type { LabelLookup } from "@/services/resources/references";
import { RESOURCE_META, editHref, newHref } from "@/services/resources/meta";
import { battleDraft, personDraft, placeDraft } from "@/services/sync/draft";
import { distanceKm, formatCoordinates, formatDistance, readCoordinates } from "@/services/sync/geo";
import { queueHref } from "@/services/sync/params";
import {
  KIND_LABELS,
  METHOD_LABELS,
  ORIGIN_LABELS,
  RUN_STATUS_LABELS,
  STATUS_LABELS,
  TRIGGER_LABELS,
  fieldLabel,
  formatCost,
  formatDateTime,
  mediaRoleLabel,
  plural,
  runDuration,
  truncate,
  valueText,
} from "@/services/sync/format";
import { altFromFile, hostOf, safeExternalUrl, safeImageUrl, safeLicenseUrl, safeSourceUrl, sourceSiteName, wikidataUrl } from "@/services/sync/urls";

// ---- suggestions ------------------------------------------------------------------------------

function entityRef(lookup: LabelLookup | null, resource: Resource, id: string): EntityRef {
  return { label: lookup?.(resource, id) ?? id, href: editHref(resource, id) };
}

/** Field values as text; coordinates as "lat, lon". */
function fieldValue(field: string, value: unknown): string {
  if (field !== "coordinates") {
    return valueText(value);
  }

  const point = readCoordinates(value);

  return point ? formatCoordinates(point) : valueText(value);
}

/** Prose fields: their values render as stacked blocks, and as a short excerpt in one-line summaries. */
const LONG_FIELDS = new Set(["bio", "summary", "description", "note"]);
const LONG_TEXT = 80;

function isLongField(field: string, values: string[]): boolean {
  return LONG_FIELDS.has(field) || values.some((value) => value.length > LONG_TEXT || value.includes("\n"));
}

function coordinateDistance(current: unknown, proposed: unknown): string | null {
  const from = readCoordinates(current);
  const to = readCoordinates(proposed);

  return from && to ? formatDistance(distanceKm(from, to)) : null;
}

type DraftValues = Record<string, unknown>;

const DRAFT_READERS: Record<DraftResource, (draft: DraftValues) => DraftValues> = {
  people: personDraft,
  battles: battleDraft,
  places: placeDraft,
};

const SUMMARY_FIELDS: Record<DraftResource, Array<[string, string]>> = {
  people: [["name", "Name"], ["nameCyr", "Name in Cyrillic"], ["title", "Title"], ["life", "Life"], ["dynasty", "Dynasty"]],
  battles: [["name", "Name"], ["year", "Year"], ["dateLabel", "Date"], ["place", "Place"], ["tone", "Outcome"]],
  places: [["name", "Name"], ["kind", "Kind"], ["fromYear", "From year"], ["toYear", "To year"]],
};

/** The draft's mapped values worth a glance: the same fields the create form will be prefilled with. */
export function draftDetails(resource: DraftResource, draft: DraftValues): Detail[] {
  const values = DRAFT_READERS[resource](draft);
  const details = SUMMARY_FIELDS[resource].filter(([key]) => values[key] !== undefined).map(([key, label]) => ({ label, value: valueText(values[key]) }));
  const point = readCoordinates({ lon: values.lon, lat: values.lat });

  return point ? [...details, { label: "Coordinates", value: formatCoordinates(point) }] : details;
}

function createHref(resource: DraftResource, id: string): string {
  return `${newHref(resource)}?fromSuggestion=${encodeURIComponent(id)}`;
}

function itemBody(proposal: ItemProposal): SuggestionBody {
  if (proposal.field === "facts") {
    return { kind: "item", label: "Add fact", text: proposal.item };
  }

  return { kind: "item", label: "Add relation", text: `${proposal.item.label}: ${proposal.item.values.join(", ")}` };
}

function bodyOf(suggestion: Suggestion, lookup: LabelLookup | null): SuggestionBody {
  switch (suggestion.kind) {
    case "link":
      return { kind: "link", title: suggestion.proposal.wikipediaTitle, url: safeSourceUrl(suggestion.proposal.url) };
    case "field": {
      const { field, current, proposed } = suggestion.proposal;
      const distance = field === "coordinates" ? coordinateDistance(current, proposed) : null;
      const texts = { current: fieldValue(field, current), proposed: fieldValue(field, proposed) };
      return { kind: "field", field: fieldLabel(field), ...texts, distance, long: isLongField(field, [texts.current, texts.proposed]) };
    }
    case "event":
      return { kind: "event", era: entityRef(lookup, "eras", suggestion.proposal.eraId), year: suggestion.proposal.event.year, text: suggestion.proposal.event.text };
    case "item":
      return itemBody(suggestion.proposal);
    case "create": {
      const resource = suggestion.proposal.resource;
      return {
        kind: "create",
        resourceLabel: RESOURCE_META[resource].singular,
        title: suggestion.proposal.wikipediaTitle,
        details: draftDetails(resource, suggestion.proposal.draft),
        reviewHref: createHref(resource, suggestion.id),
      };
    }
  }
}

const SUMMARY_EXCERPT = 90;

function summaryOf(body: SuggestionBody): string {
  switch (body.kind) {
    case "link":
      return `Link to “${body.title}”`;
    case "field":
      return body.long ? `${body.field}: “${truncate(body.proposed, SUMMARY_EXCERPT)}”` : `${body.field}: ${body.current} → ${body.proposed}`;
    case "event":
      return `${body.year}: ${body.text}`;
    case "item":
      return `${body.label}: ${body.text}`;
    case "create": {
      const name = body.details.find((detail) => detail.label === "Name")?.value ?? body.title ?? "untitled draft";
      return `New ${body.resourceLabel}: ${name}`;
    }
  }
}

function decisionOf(suggestion: Suggestion): string | null {
  if (suggestion.status === "pending") {
    return null;
  }

  const who = suggestion.decidedBy ? ` by ${suggestion.decidedBy}` : "";
  const when = suggestion.decidedAt ? `, ${formatDateTime(suggestion.decidedAt)}` : "";

  return `${STATUS_LABELS[suggestion.status]}${who}${when}`;
}

/**
 * Wikipedia / Wikidata / Commons links pass `safeSourceUrl`. Text Claude drafted per record may come
 * from any https source page the admin added, so llm suggestions also accept a plain https link.
 */
function suggestionSource(suggestion: Suggestion): { url: string; label: string } | null {
  const wiki = safeSourceUrl(suggestion.sourceUrl);

  if (wiki) {
    return { url: wiki, label: `Open on ${sourceSiteName(wiki)}` };
  }

  const external = suggestion.origin === "llm" ? safeExternalUrl(suggestion.sourceUrl) : null;
  const host = external ? hostOf(external) : null;

  return external && host ? { url: external, label: `Open on ${host}` } : null;
}

export function toSuggestionCard(suggestion: Suggestion, lookup: LabelLookup | null = null): SuggestionCard {
  const body = bodyOf(suggestion, lookup);
  const source = suggestionSource(suggestion);

  return {
    id: suggestion.id,
    kind: suggestion.kind,
    kindLabel: KIND_LABELS[suggestion.kind],
    status: suggestion.status,
    statusLabel: STATUS_LABELS[suggestion.status],
    origin: suggestion.origin,
    originLabel: ORIGIN_LABELS[suggestion.origin],
    createdAt: formatDateTime(suggestion.createdAt),
    decision: decisionOf(suggestion),
    target: suggestion.kind === "create" ? null : entityRef(lookup, suggestion.entityType, suggestion.entityId),
    evidence: suggestion.evidence && suggestion.evidence.trim().length > 0 ? suggestion.evidence : null,
    sourceUrl: source?.url ?? null,
    sourceLabel: source?.label ?? null,
    sourceHost: source ? hostOf(source.url) : null,
    summary: summaryOf(body),
    body,
  };
}

/** Resources whose labels the cards need (targets, plus eras for event suggestions). */
export function referencedResources(items: Suggestion[]): Resource[] {
  const resources = items.flatMap((item): Resource[] => {
    if (item.kind === "create") {
      return [];
    }

    return item.kind === "event" ? [item.entityType, "eras"] : [item.entityType];
  });

  return [...new Set(resources)];
}

// ---- runs -------------------------------------------------------------------------------------

function llmText(run: SyncRun): string {
  if (!run.llmEnabled) {
    return "Skipped";
  }

  return `${run.stats.llmCalls} calls · ${run.stats.llmCacheHits} cached`;
}

function runStats(run: SyncRun): Array<{ label: string; value: string }> {
  const { stats } = run;

  return [
    { label: "Sections read", value: String(stats.sectionsRead) },
    { label: "Records matched", value: String(stats.entitiesMatched) },
    { label: "Links created", value: String(stats.linksCreated) },
    { label: "Images attached", value: String(stats.imagesAttached) },
    { label: "Suggestions created", value: String(stats.suggestionsCreated) },
    { label: "Claude calls", value: run.llmEnabled ? String(stats.llmCalls) : "Skipped" },
    { label: "Cache hits", value: run.llmEnabled ? String(stats.llmCacheHits) : "—" },
    { label: "Input tokens", value: stats.llmInputTokens.toLocaleString("en-US") },
    { label: "Output tokens", value: stats.llmOutputTokens.toLocaleString("en-US") },
    { label: "Cost", value: formatCost(stats.llmCostUsd) },
  ];
}

export const FULL_RUN_SCOPE = "All sources";

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * "All sources" for a full run; "Person · stefan-nemanja" (linking to the record's edit page) for a
 * per-record one. An entity type this admin doesn't know keeps its raw name and gets no link.
 */
export function runScope(scope: SyncRunScope | null): RunScopeView {
  if (!scope) {
    return { kind: "full", text: FULL_RUN_SCOPE };
  }

  const { entityType, entityId } = scope;

  if (!SYNC_ENTITY_TYPES.includes(entityType)) {
    return { kind: "record", text: `${entityType} · ${entityId}`, href: null };
  }

  return { kind: "record", text: `${capitalize(RESOURCE_META[entityType].singular)} · ${entityId}`, href: editHref(entityType, entityId) };
}

export function toRunRow(run: SyncRun, now: number = Date.now()): RunRow {
  return {
    id: run.id,
    href: `/sync/${encodeURIComponent(run.id)}`,
    status: run.status,
    statusLabel: RUN_STATUS_LABELS[run.status],
    trigger: TRIGGER_LABELS[run.trigger],
    triggeredBy: run.triggeredBy ?? (run.trigger === "schedule" ? "Schedule" : "—"),
    startedAt: formatDateTime(run.startedAt),
    startedIso: run.startedAt,
    finishedAt: formatDateTime(run.finishedAt),
    duration: runDuration(run, now),
    matched: String(run.stats.entitiesMatched),
    images: String(run.stats.imagesAttached),
    suggestions: String(run.stats.suggestionsCreated),
    llm: llmText(run),
    cost: formatCost(run.stats.llmCostUsd),
    llmEnabled: run.llmEnabled,
    warnings: run.stats.warnings,
    error: run.error,
    stats: runStats(run),
    suggestionsHref: queueHref({ runId: run.id }),
    // An api from before per-record runs omits `scope`: those were all full runs.
    scope: runScope(run.scope ?? null),
  };
}

export function warningsLabel(count: number): string {
  return plural(count, "warning");
}

// ---- wiki panel -------------------------------------------------------------------------------

export function toWikiLinkView(link: WikiLink): WikiLinkView {
  return {
    title: link.wikipediaTitle,
    url: safeSourceUrl(link.url),
    method: link.method,
    methodLabel: METHOD_LABELS[link.method],
    wikidataId: link.wikidataId,
    wikidataUrl: wikidataUrl(link.wikidataId),
    lastSynced: link.lastSyncedAt ? formatDateTime(link.lastSyncedAt) : "Not synced yet",
  };
}

function dimension(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 1;
}

/** An api from before roles sends none: treat that as the general image. */
function roleOf(image: MediaImage): MediaRole {
  return MEDIA_ROLES.includes(image.role) ? image.role : "image";
}

export function toMediaView(image: MediaImage): MediaView {
  const role = roleOf(image);

  return {
    id: image.id,
    role,
    roleLabel: mediaRoleLabel(role, image.entityType),
    src: safeImageUrl(image.thumbUrl),
    width: dimension(image.width),
    height: dimension(image.height),
    alt: altFromFile(image.file),
    file: image.file,
    artist: image.artist && image.artist.trim().length > 0 ? image.artist : null,
    credit: image.credit && image.credit.trim().length > 0 ? image.credit : null,
    license: image.license,
    licenseUrl: safeLicenseUrl(image.licenseUrl),
    sourceUrl: safeSourceUrl(image.sourceUrl),
    hidden: image.hidden,
  };
}

/** Panel order: by role (portrait / image, coat of arms, flag), keeping the api's order within a role. */
export function toMediaViews(images: MediaImage[]): MediaView[] {
  const rank = (image: MediaImage) => MEDIA_ROLES.indexOf(roleOf(image));

  return [...images].sort((a, b) => rank(a) - rank(b)).map(toMediaView);
}

// ---- queue filters ----------------------------------------------------------------------------

/** Select options for the queue filters. "Pending" is the blank (default) status choice. */
export function filterOptions(runs: SyncRun[]): FilterOptions {
  return {
    statuses: SUGGESTION_STATUSES.filter((status) => status !== "pending").map((status) => ({ value: status, label: STATUS_LABELS[status] })),
    kinds: SUGGESTION_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] })),
    entityTypes: SYNC_ENTITY_TYPES.map((type) => ({ value: type, label: RESOURCE_META[type].label })),
    runs: runs.map((run) => ({ value: run.id, label: `${formatDateTime(run.startedAt)} · ${TRIGGER_LABELS[run.trigger]}` })),
  };
}
