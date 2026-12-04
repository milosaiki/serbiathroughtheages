import type { MediaRole, SourceKind, SuggestionKind, SuggestionOrigin, SuggestionStatus, SyncEntityType, SyncRun, SyncRunStatus, WikiLinkMethod } from "@srb/contracts";
import type { Option } from "@/types/resource";

/** Review-queue filters, read from the URL. */
export type SuggestionFilters = {
  status: SuggestionStatus;
  kind?: SuggestionKind;
  entityType?: SyncEntityType;
  entityId?: string;
  runId?: string;
  cursor?: string;
};

/**
 * Result of a small mutation (sync now, set link, unlink, hide image, sources). `fieldError` is the
 * single field's error on one-field forms; `fieldErrors` maps input names to errors on the source forms.
 */
export type ActionState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldError?: string; fieldErrors?: Record<string, string> }
  | { status: "success"; message: string };

export type Decision = "accept" | "reject";

/** Outcome of accepting or rejecting a suggestion from the queue. */
export type DecisionOutcome = {
  ok: boolean;
  message: string;
  /** Admin edit page of the entity the decision created or changed. */
  entityHref: string | null;
};

/** Dashboard card data. `available` is false while the sync endpoints are not deployed or failing. */
export type SyncSummary = { available: false; message: string } | { available: true; lastRun: SyncRun | null; pendingTotal: number };

/** A link to an admin page with a human label, e.g. the target entity of a suggestion. */
export type EntityRef = { label: string; href: string | null };

export type Detail = { label: string; value: string };

export type SuggestionBody =
  | { kind: "link"; title: string; url: string | null }
  /** `long`: prose (a biography, a summary): rendered as stacked blocks, never inline. */
  | { kind: "field"; field: string; current: string; proposed: string; distance: string | null; long: boolean }
  | { kind: "event"; era: EntityRef; year: string; text: string }
  /** `label` is "Add fact" or "Add relation"; `text` the fact, or "label: value, value" for a relation. */
  | { kind: "item"; label: string; text: string }
  | { kind: "create"; resourceLabel: string; title: string | null; details: Detail[]; reviewHref: string };

/** Everything a suggestion card renders, already formatted. Strings are untrusted text; URLs are guarded. */
export type SuggestionCard = {
  id: string;
  kind: SuggestionKind;
  kindLabel: string;
  status: SuggestionStatus;
  statusLabel: string;
  origin: SuggestionOrigin;
  originLabel: string;
  createdAt: string;
  /** "Accepted by a@b.c, 14 Nov 2026, 10:12 UTC" once decided. */
  decision: string | null;
  target: EntityRef | null;
  evidence: string | null;
  sourceUrl: string | null;
  /** "Open on Wikipedia" etc.; null when there is no safe source link. */
  sourceLabel: string | null;
  /** "britannica.com": the host of `sourceUrl`, for "Evidence from …". */
  sourceHost: string | null;
  /** One line for compact lists, e.g. "Year: 1389 → 1388". */
  summary: string;
  body: SuggestionBody;
};

export type RunStat = { label: string; value: string };

/**
 * What a run covered: every source (a full run) or one record (started from its edit page).
 * `text` is "All sources" or "Person · stefan-nemanja"; `href` is the record's edit page, null when unknown.
 */
export type RunScopeView = { kind: "full"; text: string } | { kind: "record"; text: string; href: string | null };

/** A sync run, formatted for the table and the detail page. */
export type RunRow = {
  id: string;
  href: string;
  status: SyncRunStatus;
  statusLabel: string;
  trigger: string;
  triggeredBy: string;
  startedAt: string;
  startedIso: string;
  finishedAt: string;
  duration: string;
  matched: string;
  images: string;
  suggestions: string;
  llm: string;
  cost: string;
  llmEnabled: boolean;
  warnings: string[];
  error: string | null;
  stats: RunStat[];
  suggestionsHref: string;
  scope: RunScopeView;
};

export type WikiLinkView = {
  title: string;
  url: string | null;
  method: WikiLinkMethod;
  methodLabel: string;
  wikidataId: string | null;
  wikidataUrl: string | null;
  lastSynced: string;
};

export type MediaView = {
  id: string;
  /** What the image shows (Wikidata P18 / P94 / P41); the site uses one per role. */
  role: MediaRole;
  roleLabel: string;
  src: string | null;
  width: number;
  height: number;
  alt: string;
  file: string;
  artist: string | null;
  credit: string | null;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string | null;
  hidden: boolean;
};

/** Wikipedia panel on an edit page. */
export type WikiPanelData =
  | { available: false }
  | { available: true; link: WikiLinkView | null; images: MediaView[]; pending: SuggestionCard[]; morePending: boolean; queueHref: string };

/** Select options for the queue filters. */
export type FilterOptions = { statuses: Option[]; kinds: Option[]; entityTypes: Option[]; runs: Option[] };

// ---- sources and per-record sync ---------------------------------------------------------------

/** Where a source list lives: the global list the full run reads, or one record's extra sources. */
export type SourceScope = { kind: "global" } | { kind: "entity"; entityType: SyncEntityType; entityId: string };

/** "never": not read yet; "ok": the last read worked; "error": it failed (`error` says why). */
export type SourceReadTone = "never" | "ok" | "error";

export type SourceRead = {
  tone: SourceReadTone;
  /** "Never read", "Read 3 days ago", "Read failed 2 h ago". */
  text: string;
  /** ISO timestamp of the last read, for <time>. */
  iso: string | null;
  /** "14 Nov 2026, 03:00 UTC", for the tooltip. */
  exact: string | null;
  error: string | null;
};

/** A global or per-record source, formatted for a list row. Strings are untrusted text. */
export type SourceItem = {
  id: string;
  /** The label, else the host. */
  title: string;
  /** The trimmed label; null when there is none (the edit form starts blank). */
  label: string | null;
  host: string;
  /** Guarded https href; null when the stored URL doesn't pass (shown as text only). */
  href: string | null;
  url: string;
  kind: SourceKind;
  kindLabel: string;
  /** Global sources only; null for per-record sources (they are always read). */
  enabled: boolean | null;
  read: SourceRead;
};

/** The latest per-record run, formatted for the edit-page panel. */
export type EntityRunView = {
  id: string;
  href: string;
  status: SyncRunStatus;
  statusLabel: string;
  running: boolean;
  /** "Started 15 Nov 2026, 10:02 UTC" while running, else "Finished …". */
  when: string;
  whenIso: string;
  /** One sentence for the live region: stable while the run is going so polling doesn't re-announce it. */
  summary: string;
  counts: RunStat[];
  warnings: string[];
  error: string | null;
  /** The run had no Claude API key: text extraction was skipped. */
  llmSkipped: boolean;
};

/** Other sources + latest per-record run for the edit-page panel. Unavailable on an api without these endpoints. */
export type EntitySyncData =
  | { available: false; message: string; tone: "info" | "error" }
  | { available: true; sources: SourceItem[]; canAdd: boolean; run: EntityRunView | null };
