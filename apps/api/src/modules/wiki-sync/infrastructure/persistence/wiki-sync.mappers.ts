// Row <-> contract mapping for the wiki-sync tables.
import {
  type EntitySource,
  type ItemProposal,
  type MediaImage,
  sourceKindOf,
  type SourceReadStatus,
  type Suggestion,
  type SyncEntityType,
  type SyncRun,
  type SyncRunStats,
  type SyncSource,
} from '@srb/contracts';
import type {
  EntitySource as EntitySourceRow,
  Media as MediaRow,
  Prisma,
  Suggestion as SuggestionRow,
  SyncRun as SyncRunRow,
  SyncSource as SyncSourceRow,
  WikiLink as WikiLinkRow,
} from '../../../../generated/prisma/client.js';
import type { WikiLinkRecord } from '../../application/ports/repositories.port.js';
import { emptyStats } from '../../domain/sync-run.js';

/**
 * Enum-like text columns are guarded by CHECK constraints and jsonb columns are only ever written
 * from typed values, so reading them back as contract types is a trusted narrowing, kept here.
 */
function trusted<T>(value: unknown): T {
  return value as T;
}

export function toSyncRun(row: SyncRunRow): SyncRun {
  const stored = (row.stats ?? {}) as Prisma.JsonObject;
  return {
    id: row.id,
    trigger: trusted<SyncRun['trigger']>(row.trigger),
    triggeredBy: row.triggeredBy,
    status: trusted<SyncRun['status']>(row.status),
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    stats: { ...emptyStats(), ...trusted<Partial<SyncRunStats>>(stored) },
    error: row.error,
    llmEnabled: row.llmEnabled,
    scope:
      row.scopeEntityType !== null && row.scopeEntityId !== null
        ? {
            entityType: trusted<SyncEntityType>(row.scopeEntityType),
            entityId: row.scopeEntityId,
          }
        : null,
  };
}

export function statsJson(stats: SyncRunStats): Prisma.InputJsonObject {
  return { ...stats, warnings: [...stats.warnings] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * The "item" proposal, checked rather than trusted: it is the newest jsonb shape and the one accept
 * appends to curated content as is. A malformed row is a bug, so it fails loudly instead of being
 * shown (or applied) half-formed.
 */
function itemProposal(id: string, value: unknown): ItemProposal {
  if (isRecord(value)) {
    const { field, item } = value;
    if (field === 'facts' && isNonEmptyString(item)) {
      return { field, item };
    }
    if (field === 'relations' && isRecord(item)) {
      const { label, values } = item;
      if (
        isNonEmptyString(label) &&
        Array.isArray(values) &&
        values.length > 0 &&
        values.every(isNonEmptyString)
      ) {
        return { field, item: { label, values } };
      }
    }
  }
  throw new Error(`Suggestion ${id} has a malformed item proposal`);
}

export function toSuggestion(row: SuggestionRow): Suggestion {
  return trusted<Suggestion>({
    id: row.id,
    runId: row.runId,
    kind: row.kind,
    status: row.status,
    origin: row.origin,
    entityType: row.entityType,
    entityId: row.entityId,
    proposal:
      row.kind === 'item' ? itemProposal(row.id, row.proposal) : row.proposal,
    sourceUrl: row.sourceUrl,
    evidence: row.evidence,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decidedBy: row.decidedBy,
  });
}

export function toWikiLinkRecord(row: WikiLinkRow): WikiLinkRecord {
  return {
    entityType: trusted<WikiLinkRecord['entityType']>(row.entityType),
    entityId: row.entityId,
    wikipediaTitle: row.wikipediaTitle,
    wikidataId: row.wikidataId,
    method: trusted<WikiLinkRecord['method']>(row.method),
    lastSyncedAt: row.lastSyncedAt,
  };
}

export function toMediaImage(row: MediaRow): MediaImage {
  return {
    id: row.id,
    entityType: trusted<MediaImage['entityType']>(row.entityType),
    entityId: row.entityId,
    role: trusted<MediaImage['role']>(row.role),
    file: row.file,
    sourceUrl: row.sourceUrl,
    originalUrl: row.originalUrl,
    thumbUrl: row.thumbUrl,
    width: row.width,
    height: row.height,
    license: row.license,
    licenseUrl: row.licenseUrl,
    artist: row.artist,
    credit: row.credit,
    hidden: row.hidden,
    fetchedAt: row.fetchedAt.toISOString(),
  };
}

export function toSyncSource(row: SyncSourceRow): SyncSource {
  return {
    id: row.id,
    url: row.url,
    label: row.label,
    kind: sourceKindOf(row.url),
    enabled: row.enabled,
    sort: row.sort,
    createdAt: row.createdAt.toISOString(),
    lastReadAt: row.lastReadAt?.toISOString() ?? null,
    lastStatus: trusted<SourceReadStatus | null>(row.lastStatus),
    lastError: row.lastError,
  };
}

export function toEntitySource(row: EntitySourceRow): EntitySource {
  return {
    id: row.id,
    entityType: trusted<SyncEntityType>(row.entityType),
    entityId: row.entityId,
    url: row.url,
    label: row.label,
    kind: sourceKindOf(row.url),
    createdAt: row.createdAt.toISOString(),
    lastReadAt: row.lastReadAt?.toISOString() ?? null,
    lastStatus: trusted<SourceReadStatus | null>(row.lastStatus),
    lastError: row.lastError,
  };
}
