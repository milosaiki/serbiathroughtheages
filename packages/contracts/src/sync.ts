// Wikipedia sync: sources, runs, review-queue suggestions, wiki links and images.
// HTTP behaviour: docs/wiki-sync.md.

import { z } from "zod";
import { slugSchema } from "./schemas.js";

/** Resources that can be linked to a Wikipedia article (reigns have no article of their own). */
export const SYNC_ENTITY_TYPES = ["eras", "people", "battles", "dynasties", "cities", "places"] as const;
export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];

// ---- runs ------------------------------------------------------------------------------------

export const SYNC_RUN_STATUSES = ["running", "succeeded", "partial", "failed"] as const;
export type SyncRunStatus = (typeof SYNC_RUN_STATUSES)[number];

export const SYNC_TRIGGERS = ["schedule", "manual"] as const;
export type SyncTrigger = (typeof SYNC_TRIGGERS)[number];

export type SyncRunStats = {
  sectionsRead: number;
  entitiesMatched: number;
  linksCreated: number;
  imagesAttached: number;
  suggestionsCreated: number;
  /** Claude calls actually made (cache hits excluded). */
  llmCalls: number;
  llmCacheHits: number;
  llmInputTokens: number;
  llmOutputTokens: number;
  llmCostUsd: number;
  /** Non-fatal problems, e.g. "Wikidata batch 3 failed: 503". Max 50 entries. */
  warnings: string[];
};

/** The one record a per-record run covers. */
export type SyncRunScope = { entityType: SyncEntityType; entityId: string };

export type SyncRun = {
  id: string;
  trigger: SyncTrigger;
  /** Admin email for manual runs, null for scheduled ones. */
  triggeredBy: string | null;
  status: SyncRunStatus;
  /** ISO 8601. */
  startedAt: string;
  finishedAt: string | null;
  stats: SyncRunStats;
  /** Present when status is "failed". Never contains secrets. */
  error: string | null;
  /** False when ANTHROPIC_API_KEY is unset: the run skipped the Claude step. */
  llmEnabled: boolean;
  /** The record a per-record run (POST /v1/admin/sync/entities/:entityType/:entityId) covered; null for full runs. */
  scope: SyncRunScope | null;
};

/** GET /v1/admin/sync/runs query: optionally only the runs scoped to one record (both keys or neither). */
export const syncRunListQuerySchema = z
  .strictObject({
    entityType: z.enum(SYNC_ENTITY_TYPES).optional(),
    entityId: slugSchema.optional(),
  })
  .refine((query) => (query.entityType === undefined) === (query.entityId === undefined), {
    message: "Pass entityType and entityId together",
    path: ["entityId"],
  });
export type SyncRunListQuery = z.infer<typeof syncRunListQuerySchema>;

// ---- wiki links ------------------------------------------------------------------------------

export const WIKI_LINK_METHODS = ["exact", "accepted", "admin"] as const;
export type WikiLinkMethod = (typeof WIKI_LINK_METHODS)[number];

export type WikiLink = {
  entityType: SyncEntityType;
  entityId: string;
  wikipediaTitle: string;
  wikidataId: string | null;
  /** https://en.wikipedia.org/wiki/... */
  url: string;
  /** "exact": auto-matched by title + Wikidata type; "accepted": from a link suggestion; "admin": set by hand (the job never re-matches it). */
  method: WikiLinkMethod;
  lastSyncedAt: string | null;
};

/** A Wikipedia article title as the api accepts it (non-empty, at most 255 characters, no `#<>[]{}|`). */
export const wikipediaTitleSchema = z.string().trim().min(1).max(255).refine((t) => !/[#<>[\]{}|]/.test(t), "Not a valid Wikipedia title");

const WIKIPEDIA_URL = /^https?:\/\/en\.(?:m\.)?wikipedia\.org\/wiki\/([^?#]+)(?:[?#].*)?$/i;

/** "https://en.wikipedia.org/wiki/Serbian_Empire" → "Serbian Empire"; anything else is returned as typed. */
export function wikipediaTitleFromInput(input: string): string {
  const trimmed = input.trim();
  const match = WIKIPEDIA_URL.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  try {
    return decodeURIComponent(match[1]).replace(/_/g, " ").trim();
  } catch {
    return trimmed;
  }
}

/**
 * PUT /v1/admin/wiki-links/:entityType/:entityId — pin a manual match. `wikipediaTitle` takes a
 * title or a full en.wikipedia.org article URL (a #section fragment is dropped: the whole article is linked).
 */
export const wikiLinkSetSchema = z.strictObject({
  wikipediaTitle: z.string().transform(wikipediaTitleFromInput).pipe(wikipediaTitleSchema),
});
export type WikiLinkSet = z.infer<typeof wikiLinkSetSchema>;

// ---- sources ---------------------------------------------------------------------------------

/**
 * How a source URL is read (derived from the URL, never stored):
 * - "wikipedia": an en.wikipedia.org / en.m.wikipedia.org /wiki/<title> article, read through MediaWiki
 * - "web": any other https page, read through the guarded web reader (text only: no links, no images)
 */
export const SOURCE_KINDS = ["wikipedia", "web"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export function sourceKindOf(url: string): SourceKind {
  return WIKIPEDIA_URL.test(url.trim()) ? "wikipedia" : "web";
}

/** Outcome of the last read of a source; null until it is first read. */
export const SOURCE_READ_STATUSES = ["ok", "error"] as const;
export type SourceReadStatus = (typeof SOURCE_READ_STATUSES)[number];

export const MAX_SOURCE_URL_LENGTH = 2048;

function isPlainHttpsUrl(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    url.hostname.replace(/\.+$/, "") !== "" &&
    url.username === "" &&
    url.password === ""
  );
}

/**
 * The canonical form a source URL is stored and compared in (so one page is one source): the WHATWG
 * href (lowercase host, default port dropped, path dot-segments resolved), with trailing dots on the
 * host and the #fragment removed. Assumes `isPlainHttpsUrl(value)`.
 */
export function normalizeSourceUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  const host = url.hostname.replace(/\.+$/, "");
  if (host !== url.hostname) {
    url.hostname = host;
  }
  return url.href;
}

/**
 * A full https:// URL without credentials, output in its normalised form (`normalizeSourceUrl`:
 * `HTTPS://Example.COM:443/a#x` → `https://example.com/a`). Host safety (no private addresses) is
 * checked when the page is read.
 */
export const sourceUrlSchema = z
  .string()
  .trim()
  .max(MAX_SOURCE_URL_LENGTH, `At most ${MAX_SOURCE_URL_LENGTH} characters`)
  .refine(isPlainHttpsUrl, "Use a full https:// URL")
  .transform(normalizeSourceUrl)
  // Normalising can lengthen a URL (percent-encoding, punycode), so the cap is checked again.
  .pipe(z.string().max(MAX_SOURCE_URL_LENGTH, `At most ${MAX_SOURCE_URL_LENGTH} characters`));

const sourceLabelSchema = z.string().trim().min(1).max(120);

/** A global source the full run reads, in `sort` order (GET /v1/admin/sync/sources). */
export type SyncSource = {
  id: string;
  url: string;
  label: string | null;
  kind: SourceKind;
  /** Disabled sources stay listed but runs skip them. */
  enabled: boolean;
  sort: number;
  /** ISO 8601. */
  createdAt: string;
  lastReadAt: string | null;
  lastStatus: SourceReadStatus | null;
  /** Why the last read failed (max 500 chars, never secrets); null when it succeeded or never ran. */
  lastError: string | null;
};

/** POST /v1/admin/sync/sources. A duplicate URL is 409 `source_exists`. */
export const syncSourceCreateSchema = z.strictObject({
  url: sourceUrlSchema,
  label: sourceLabelSchema.optional(),
});
export type SyncSourceCreate = z.infer<typeof syncSourceCreateSchema>;

/** PATCH /v1/admin/sync/sources/:id. `label: null` clears the label. */
export const syncSourceUpdateSchema = z.strictObject({
  label: sourceLabelSchema.nullable().optional(),
  enabled: z.boolean().optional(),
  sort: z.number().int().min(0).max(32767).optional(),
});
export type SyncSourceUpdate = z.infer<typeof syncSourceUpdateSchema>;

/** Most extra sources one record may have; adding another is 400 `source_limit`. */
export const MAX_ENTITY_SOURCES = 10;

/**
 * An extra source URL for one record (GET /v1/admin/entity-sources/:entityType/:entityId), read for
 * text only by that record's per-record sync. The record's Wikipedia link stays the only path to
 * Wikidata facts and Commons images.
 */
export type EntitySource = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  url: string;
  label: string | null;
  kind: SourceKind;
  /** ISO 8601. */
  createdAt: string;
  lastReadAt: string | null;
  lastStatus: SourceReadStatus | null;
  lastError: string | null;
};

/** POST /v1/admin/entity-sources/:entityType/:entityId. A URL the record already has is 409 `source_exists`. */
export const entitySourceCreateSchema = z.strictObject({
  url: sourceUrlSchema,
  label: sourceLabelSchema.optional(),
});
export type EntitySourceCreate = z.infer<typeof entitySourceCreateSchema>;

// ---- media -----------------------------------------------------------------------------------

/**
 * What an image shows, by the Wikidata statement it came from:
 * - "image": P18 (a ruler's portrait, a battle painting, a building), else the page's lead image
 * - "coat-of-arms": P94 (a state's, dynasty's or person's arms or emblem)
 * - "flag": P41
 * An entity has at most one visible image per role.
 */
export const MEDIA_ROLES = ["image", "coat-of-arms", "flag"] as const;
export type MediaRole = (typeof MEDIA_ROLES)[number];

export type MediaImage = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  role: MediaRole;
  /** Commons file name without the "File:" prefix. */
  file: string;
  /** Commons file description page (the attribution link). */
  sourceUrl: string;
  /** upload.wikimedia.org only. */
  originalUrl: string;
  /** upload.wikimedia.org standard Commons thumbnail, ~960px wide (or the original when smaller). */
  thumbUrl: string;
  width: number;
  height: number;
  /** e.g. "CC BY-SA 4.0", "Public domain". */
  license: string;
  licenseUrl: string | null;
  /** Plain text (HTML stripped). */
  artist: string | null;
  credit: string | null;
  /** Hidden images stay in the table so the job does not re-attach them. */
  hidden: boolean;
  fetchedAt: string;
};

/** PATCH /v1/admin/media/:id */
export const mediaUpdateSchema = z.strictObject({ hidden: z.boolean() });
export type MediaUpdate = z.infer<typeof mediaUpdateSchema>;

// ---- suggestions -----------------------------------------------------------------------------

/**
 * - "link": a Wikipedia article for an unlinked record
 * - "field": replace one field's value (a Wikidata fact, or text drafted by Claude); stale-checked on accept
 * - "event": append one event to an era
 * - "item": append one fact or relation to a person
 * - "create": a draft for a missing record
 */
export const SUGGESTION_KINDS = ["link", "field", "event", "item", "create"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const SUGGESTION_STATUSES = ["pending", "accepted", "rejected", "superseded"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

/** "wikidata" = deterministic fact from Wikidata/Wikipedia metadata; "llm" = drafted by Claude from article text. */
export const SUGGESTION_ORIGINS = ["wikidata", "llm"] as const;
export type SuggestionOrigin = (typeof SUGGESTION_ORIGINS)[number];

/** Fields a Wikidata fact may replace, per resource ("field" suggestions, origin "wikidata"). "coordinates" means the {lon, lat} pair. */
export const WIKIDATA_SUGGESTABLE_FIELDS = {
  people: ["nameCyr", "life"],
  battles: ["year", "coordinates"],
  places: ["coordinates"],
  cities: ["coordinates"],
  eras: [],
  dynasties: [],
} as const satisfies Record<SyncEntityType, readonly string[]>;

/** Fields Claude may replace from source text, per resource ("field" suggestions, origin "llm"). */
export const TEXT_SUGGESTABLE_FIELDS = {
  people: ["bio", "title", "reignLabel", "reignRanges"],
  battles: ["summary", "result", "serbianSide", "opponent", "dateLabel", "place"],
  eras: ["summary"],
  dynasties: ["note", "span"],
  places: ["description"],
  cities: [],
} as const satisfies Record<SyncEntityType, readonly string[]>;

/** List fields Claude may append one item to from source text ("item" suggestions). Era events use the "event" kind. */
export const TEXT_ITEM_FIELDS = {
  people: ["facts", "relations"],
} as const;

/** Every field a "field" suggestion may target, per resource: Wikidata facts plus text replacements. Accept validates against this. */
export const SUGGESTABLE_FIELDS = {
  people: [...WIKIDATA_SUGGESTABLE_FIELDS.people, ...TEXT_SUGGESTABLE_FIELDS.people],
  battles: [...WIKIDATA_SUGGESTABLE_FIELDS.battles, ...TEXT_SUGGESTABLE_FIELDS.battles],
  places: [...WIKIDATA_SUGGESTABLE_FIELDS.places, ...TEXT_SUGGESTABLE_FIELDS.places],
  cities: [...WIKIDATA_SUGGESTABLE_FIELDS.cities, ...TEXT_SUGGESTABLE_FIELDS.cities],
  eras: [...WIKIDATA_SUGGESTABLE_FIELDS.eras, ...TEXT_SUGGESTABLE_FIELDS.eras],
  dynasties: [...WIKIDATA_SUGGESTABLE_FIELDS.dynasties, ...TEXT_SUGGESTABLE_FIELDS.dynasties],
} as const satisfies Record<SyncEntityType, readonly string[]>;

export type LinkProposal = { wikipediaTitle: string; wikidataId: string | null; url: string };
export type FieldProposal = { field: string; current: unknown; proposed: unknown };
export type EventProposal = { eraId: string; event: { year: string; text: string } };
/** One item to append to a person's list field. Relation values are person ids where a name matched, else free text. */
export type ItemProposal = { field: "facts"; item: string } | { field: "relations"; item: { label: string; values: string[] } };
/**
 * A draft for a missing entity. Partial: the admin completes required fields before accepting.
 * `draft` keys are exactly the resource's *CreateSchema field names with the same value types
 * (numbers for years and coordinates, `lon`/`lat` as separate keys, `id` as a suggested slug);
 * unknown keys are never emitted.
 */
export type CreateProposal = { resource: "people" | "battles" | "places"; draft: Record<string, unknown>; wikipediaTitle: string | null };

type SuggestionBase = {
  id: string;
  runId: string;
  status: SuggestionStatus;
  origin: SuggestionOrigin;
  /** URL the value came from: the Wikipedia/Wikidata page, or the source page for text drafted by Claude. */
  sourceUrl: string;
  /** Verbatim supporting excerpt, max 300 chars (a quote of at most 25 words for text drafted per record). Null for pure Wikidata facts. */
  evidence: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
};

export type Suggestion =
  | (SuggestionBase & { kind: "link"; entityType: SyncEntityType; entityId: string; proposal: LinkProposal })
  | (SuggestionBase & { kind: "field"; entityType: SyncEntityType; entityId: string; proposal: FieldProposal })
  | (SuggestionBase & { kind: "event"; entityType: "eras"; entityId: string; proposal: EventProposal })
  | (SuggestionBase & { kind: "item"; entityType: "people"; entityId: string; proposal: ItemProposal })
  | (SuggestionBase & { kind: "create"; entityType: CreateProposal["resource"]; entityId: null; proposal: CreateProposal });

/** GET /v1/admin/suggestions query. */
export const suggestionListQuerySchema = z.strictObject({
  status: z.enum(SUGGESTION_STATUSES).default("pending"),
  kind: z.enum(SUGGESTION_KINDS).optional(),
  entityType: z.enum(SYNC_ENTITY_TYPES).optional(),
  entityId: slugSchema.optional(),
  runId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  /** Opaque keyset cursor from the previous page's nextCursor. */
  cursor: z.string().max(200).optional(),
});
export type SuggestionListQuery = z.infer<typeof suggestionListQuerySchema>;

/** `pendingTotal` is the global count of pending suggestions, independent of the query's filters. */
export type SuggestionPage = { items: Suggestion[]; nextCursor: string | null; pendingTotal: number };

/**
 * POST /v1/admin/suggestions/:id/accept body.
 * - link / field / event / item: empty object, or omit the body.
 * - create: `payload` is required and must pass the resource's *CreateSchema (the admin completed the draft).
 */
export const suggestionAcceptSchema = z.strictObject({ payload: z.record(z.string(), z.unknown()).optional() });
export type SuggestionAccept = z.infer<typeof suggestionAcceptSchema>;

export type SuggestionDecision = { suggestion: Suggestion; entityId: string | null };
