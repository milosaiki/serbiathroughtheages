// Display helpers for sync runs and suggestions. Pure; times are shown in UTC like the cron schedule.

import type { MediaRole, SourceKind, SuggestionKind, SuggestionOrigin, SuggestionStatus, SyncEntityType, SyncRun, SyncRunStatus, SyncTrigger, WikiLinkMethod } from "@srb/contracts";

const DATE_TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** "14 Nov 2026, 03:00 UTC"; "—" for a missing or unparseable timestamp. */
export function formatDateTime(iso: string | null): string {
  if (!iso) {
    return "—";
  }

  const time = Date.parse(iso);

  return Number.isNaN(time) ? "—" : `${DATE_TIME.format(time)} UTC`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5 min ago", "3 h ago", "2 days ago"; older than 30 days (or in the future) → the UTC date. "—" when unparseable. */
export function formatRelative(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);

  if (Number.isNaN(time)) {
    return "—";
  }

  const elapsed = now - time;

  if (elapsed < -MINUTE || elapsed >= 30 * DAY) {
    return `on ${formatDateTime(iso)}`;
  }

  if (elapsed < MINUTE) {
    return "just now";
  }

  if (elapsed < HOUR) {
    return `${Math.floor(elapsed / MINUTE)} min ago`;
  }

  if (elapsed < DAY) {
    return `${Math.floor(elapsed / HOUR)} h ago`;
  }

  const days = Math.floor(elapsed / DAY);

  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** "45 s", "3 min 12 s", "1 h 4 min". */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));

  if (seconds < 60) {
    return `${seconds} s`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min ${seconds % 60} s`;
  }

  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Run duration; a running run counts up to `now`. */
export function runDuration(run: SyncRun, now: number = Date.now()): string {
  const start = Date.parse(run.startedAt);
  const end = run.finishedAt ? Date.parse(run.finishedAt) : now;

  if (Number.isNaN(start) || Number.isNaN(end)) {
    return "—";
  }

  return run.finishedAt ? formatDuration(end - start) : `${formatDuration(end - start)} so far`;
}

export function formatCost(usd: number): string {
  return `$${(Number.isFinite(usd) ? usd : 0).toFixed(2)}`;
}

export const SOURCE_KIND_LABELS: Record<SourceKind, string> = { wikipedia: "Wikipedia", web: "Web" };

export const RUN_STATUS_LABELS: Record<SyncRunStatus, string> = { running: "Running", succeeded: "Succeeded", partial: "Partial", failed: "Failed" };

export const TRIGGER_LABELS: Record<SyncTrigger, string> = { schedule: "Scheduled", manual: "Manual" };

export const KIND_LABELS: Record<SuggestionKind, string> = { link: "Wikipedia link", field: "Field update", event: "Era event", item: "Fact or relation", create: "New record" };

/** Kind as a noun inside a sentence ("Accepted the field update suggestion."). */
export const KIND_NOUNS: Record<SuggestionKind, string> = { link: "Wikipedia link", field: "field update", event: "era event", item: "fact or relation", create: "new record" };

export const STATUS_LABELS: Record<SuggestionStatus, string> = { pending: "Pending", accepted: "Accepted", rejected: "Rejected", superseded: "Superseded" };

export const ORIGIN_LABELS: Record<SuggestionOrigin, string> = { wikidata: "Wikidata", llm: "AI-drafted" };

export const METHOD_LABELS: Record<WikiLinkMethod, string> = { exact: "Auto", accepted: "Accepted", admin: "Set by admin" };

export const MEDIA_ROLE_LABELS: Record<MediaRole, string> = { image: "Portrait / image", "coat-of-arms": "Coat of arms", flag: "Flag" };

/** "image" is a ruler's portrait on people and a painting, building or map elsewhere. */
export function mediaRoleLabel(role: MediaRole, entityType: SyncEntityType): string {
  if (role !== "image") {
    return MEDIA_ROLE_LABELS[role];
  }

  return entityType === "people" ? "Portrait" : "Image";
}

/** Field names as the edit forms label them. */
const FIELD_LABELS: Record<string, string> = {
  nameCyr: "Name in Cyrillic",
  life: "Life",
  year: "Year",
  coordinates: "Coordinates",
  bio: "Biography",
  title: "Title",
  reignLabel: "Reign label",
  reignRanges: "Reign ranges",
  facts: "Facts",
  relations: "Relations",
  summary: "Summary",
  result: "Result",
  serbianSide: "Serbian side",
  opponent: "Opponent",
  dateLabel: "Date label",
  place: "Place",
  note: "Note",
  span: "Span",
  description: "Description",
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** Any proposal value as plain text (objects as compact JSON). */
export function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  try {
    return JSON.stringify(value);
  } catch {
    return "—";
  }
}

export function plural(count: number, noun: string, many: string = `${noun}s`): string {
  return `${count} ${count === 1 ? noun : many}`;
}

/** Whitespace collapsed, cut at a word boundary to at most `max` characters, with "…". */
export function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();

  if (flat.length <= max) {
    return flat;
  }

  const cut = flat.slice(0, max - 1);

  // The cut already ends a word: keep it whole.
  if (flat[max - 1] === " ") {
    return `${cut.trimEnd()}…`;
  }

  const space = cut.lastIndexOf(" ");

  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
