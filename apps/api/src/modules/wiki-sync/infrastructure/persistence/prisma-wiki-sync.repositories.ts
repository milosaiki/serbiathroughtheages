// ADAPTERS: the wiki-sync repository ports over Prisma.
import { Injectable } from '@nestjs/common';
import type {
  EntitySource,
  MediaImage,
  Suggestion,
  SyncRun,
  SyncRunScope,
  SyncRunStats,
  SyncSource,
} from '@srb/contracts';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../shared/prisma/prisma.service.js';
import {
  type CachedExtraction,
  type CachedProfile,
  ExtractionCache,
} from '../../application/ports/article-extractor.port.js';
import {
  EntitySourceRepository,
  MediaRepository,
  type NewMedia,
  type NewSource,
  type SourceRead,
  SuggestionRepository,
  type SupersedeSlot,
  SyncRunRepository,
  type SyncSourcePatch,
  SyncSourceRepository,
  type WikiLinkRecord,
  WikiLinkRepository,
} from '../../application/ports/repositories.port.js';
import type {
  NewSuggestion,
  SuggestionCursor,
  SuggestionFilter,
} from '../../domain/suggestion.js';
import type { EntityRef } from '../../domain/sync-entity.js';
import { emptyStats, type LlmUsage } from '../../domain/sync-run.js';
import { SourceExistsError } from '../../domain/wiki-sync.errors.js';
import {
  statsJson,
  toEntitySource,
  toMediaImage,
  toSuggestion,
  toSyncRun,
  toSyncSource,
  toWikiLinkRecord,
} from './wiki-sync.mappers.js';
import {
  profileFromOutput,
  profileOutput,
  sectionFromOutput,
} from './llm-extraction-output.js';

@Injectable()
export class PrismaSyncRunRepository extends SyncRunRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async create(input: {
    trigger: SyncRun['trigger'];
    triggeredBy: string | null;
    llmEnabled: boolean;
    scope: SyncRunScope | null;
  }): Promise<SyncRun> {
    const row = await this.db.syncRun.create({
      data: {
        trigger: input.trigger,
        triggeredBy: input.triggeredBy,
        llmEnabled: input.llmEnabled,
        scopeEntityType: input.scope?.entityType ?? null,
        scopeEntityId: input.scope?.entityId ?? null,
        status: 'running',
        stats: statsJson(emptyStats()),
      },
    });
    return toSyncRun(row);
  }

  async saveStats(id: string, stats: SyncRunStats): Promise<void> {
    await this.db.syncRun.updateMany({
      where: { id, status: 'running' },
      data: { stats: statsJson(stats) },
    });
  }

  async finish(
    id: string,
    result: {
      status: Exclude<SyncRun['status'], 'running'>;
      stats: SyncRunStats;
      error: string | null;
    },
  ): Promise<void> {
    await this.db.syncRun.update({
      where: { id },
      data: {
        status: result.status,
        stats: statsJson(result.stats),
        error: result.error,
        finishedAt: new Date(),
      },
    });
  }

  async findById(id: string): Promise<SyncRun | null> {
    const row = await this.db.syncRun.findUnique({ where: { id } });
    return row ? toSyncRun(row) : null;
  }

  async listLatest(limit: number, scope?: SyncRunScope): Promise<SyncRun[]> {
    const rows = await this.db.syncRun.findMany({
      where: scope
        ? { scopeEntityType: scope.entityType, scopeEntityId: scope.entityId }
        : {},
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toSyncRun);
  }

  async failRunning(error: string, startedBefore?: Date): Promise<number> {
    const { count } = await this.db.syncRun.updateMany({
      where: {
        status: 'running',
        ...(startedBefore ? { startedAt: { lt: startedBefore } } : {}),
      },
      data: { status: 'failed', error, finishedAt: new Date() },
    });
    return count;
  }
}

function entityWhere(ref: EntityRef): { entityType: string; entityId: string } {
  return { entityType: ref.entityType, entityId: ref.entityId };
}

/** Inserts, skipping fingerprints that exist in any status. Works on the client or inside a transaction. */
async function insertSuggestions(
  db: Prisma.TransactionClient,
  runId: string,
  items: readonly NewSuggestion[],
): Promise<number> {
  if (items.length === 0) {
    return 0;
  }
  const { count } = await db.suggestion.createMany({
    data: items.map((item) => ({
      runId,
      kind: item.kind,
      origin: item.origin,
      entityType: item.entityType,
      entityId: item.entityId,
      proposal: item.proposal as Prisma.InputJsonObject,
      sourceUrl: item.sourceUrl,
      evidence: item.evidence,
      fingerprint: item.fingerprint,
    })),
    skipDuplicates: true,
  });
  return count;
}

/** A 64-bit advisory lock key for one record, namespaced by what the lock protects. */
export function entityLockKey(scope: string, ref: EntityRef): string {
  return `${scope}:${ref.entityType}:${ref.entityId}`;
}

@Injectable()
export class PrismaSuggestionRepository extends SuggestionRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  insertMany(runId: string, items: readonly NewSuggestion[]): Promise<number> {
    return insertSuggestions(this.db, runId, items);
  }

  saveBatch(
    runId: string,
    items: readonly NewSuggestion[],
    slots: readonly SupersedeSlot[],
  ): Promise<number> {
    return this.db.$transaction(async (tx) => {
      for (const slot of slots) {
        if (slot.keepFingerprints.length > 0) {
          // Re-proposed: superseded by a newer proposal (decidedBy null), never a stale accept
          // (unclaim keeps the admin in decidedBy), so a stale row stays superseded.
          await tx.suggestion.updateMany({
            where: {
              ...entityWhere(slot.ref),
              kind: 'field',
              origin: 'llm',
              status: 'superseded',
              decidedBy: null,
              fingerprint: { in: [...slot.keepFingerprints] },
            },
            data: { status: 'pending', decidedAt: null },
          });
        }
        await tx.suggestion.updateMany({
          where: {
            ...entityWhere(slot.ref),
            kind: 'field',
            origin: 'llm',
            status: 'pending',
            proposal: { path: ['field'], equals: slot.field },
            ...(slot.keepFingerprints.length > 0
              ? { fingerprint: { notIn: [...slot.keepFingerprints] } }
              : {}),
          },
          data: {
            status: 'superseded',
            decidedAt: new Date(),
            decidedBy: null,
          },
        });
      }
      return insertSuggestions(tx, runId, items);
    });
  }

  async claim(id: string, decidedBy: string): Promise<Suggestion | null> {
    const { count } = await this.db.suggestion.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'accepted', decidedAt: new Date(), decidedBy },
    });
    return count === 0 ? null : this.findById(id);
  }

  async unclaim(id: string, to: 'pending' | 'superseded'): Promise<void> {
    await this.db.suggestion.updateMany({
      where: { id, status: 'accepted' },
      data:
        to === 'pending'
          ? { status: 'pending', decidedAt: null, decidedBy: null }
          : { status: 'superseded', decidedAt: new Date() },
    });
  }

  async findById(id: string): Promise<Suggestion | null> {
    const row = await this.db.suggestion.findUnique({ where: { id } });
    return row ? toSuggestion(row) : null;
  }

  async list(
    filter: SuggestionFilter,
    after: SuggestionCursor | null,
    limit: number,
  ): Promise<Suggestion[]> {
    const where: Prisma.SuggestionWhereInput = {
      status: filter.status,
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.entityType ? { entityType: filter.entityType } : {}),
      ...(filter.entityId ? { entityId: filter.entityId } : {}),
      ...(filter.runId ? { runId: filter.runId } : {}),
      ...(after
        ? {
            OR: [
              { createdAt: { lt: new Date(after.createdAt) } },
              { createdAt: new Date(after.createdAt), id: { lt: after.id } },
            ],
          }
        : {}),
    };
    const rows = await this.db.suggestion.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toSuggestion);
  }

  countPending(): Promise<number> {
    return this.db.suggestion.count({ where: { status: 'pending' } });
  }

  async decide(
    id: string,
    status: 'accepted' | 'rejected' | 'superseded',
    decidedBy: string | null,
  ): Promise<Suggestion | null> {
    const { count } = await this.db.suggestion.updateMany({
      where: { id, status: 'pending' },
      data: { status, decidedAt: new Date(), decidedBy },
    });
    return count === 0 ? null : this.findById(id);
  }

  async supersedePendingLinks(
    ref: EntityRef,
    exceptId: string | null,
  ): Promise<void> {
    await this.db.suggestion.updateMany({
      where: {
        ...entityWhere(ref),
        kind: 'link',
        status: 'pending',
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      data: { status: 'superseded', decidedAt: new Date() },
    });
  }

  async deletePendingFor(ref: EntityRef): Promise<number> {
    const { count } = await this.db.suggestion.deleteMany({
      where: { ...entityWhere(ref), status: 'pending' },
    });
    return count;
  }
}

function linkKey(ref: EntityRef): Prisma.WikiLinkWhereUniqueInput {
  return { entityType_entityId: entityWhere(ref) };
}

@Injectable()
export class PrismaWikiLinkRepository extends WikiLinkRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async find(ref: EntityRef): Promise<WikiLinkRecord | null> {
    const row = await this.db.wikiLink.findUnique({ where: linkKey(ref) });
    return row ? toWikiLinkRecord(row) : null;
  }

  async listAll(): Promise<WikiLinkRecord[]> {
    const rows = await this.db.wikiLink.findMany({
      orderBy: [{ entityType: 'asc' }, { entityId: 'asc' }],
    });
    return rows.map(toWikiLinkRecord);
  }

  async save(link: WikiLinkRecord): Promise<WikiLinkRecord> {
    const data = {
      wikipediaTitle: link.wikipediaTitle,
      wikidataId: link.wikidataId,
      method: link.method,
      lastSyncedAt: link.lastSyncedAt,
    };
    const row = await this.db.wikiLink.upsert({
      where: linkKey(link),
      create: { ...entityWhere(link), ...data },
      update: data,
    });
    return toWikiLinkRecord(row);
  }

  async markSynced(
    updates: readonly { ref: EntityRef; wikidataId: string | null }[],
    at: Date,
  ): Promise<void> {
    if (updates.length === 0) {
      return;
    }
    await this.db.$transaction(
      updates.map((u) =>
        this.db.wikiLink.updateMany({
          where: entityWhere(u.ref),
          data: {
            lastSyncedAt: at,
            ...(u.wikidataId ? { wikidataId: u.wikidataId } : {}),
          },
        }),
      ),
    );
  }

  async delete(ref: EntityRef): Promise<boolean> {
    const { count } = await this.db.wikiLink.deleteMany({
      where: entityWhere(ref),
    });
    return count > 0;
  }
}

@Injectable()
export class PrismaMediaRepository extends MediaRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async listFor(ref: EntityRef): Promise<MediaImage[]> {
    const rows = await this.db.media.findMany({
      where: entityWhere(ref),
      orderBy: [{ fetchedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toMediaImage);
  }

  async setHidden(id: string, hidden: boolean): Promise<MediaImage | null> {
    const { count } = await this.db.media.updateMany({
      where: { id },
      data: { hidden },
    });
    if (count === 0) {
      return null;
    }
    const row = await this.db.media.findUnique({ where: { id } });
    return row ? toMediaImage(row) : null;
  }

  async insertMissing(items: readonly NewMedia[]): Promise<number> {
    if (items.length === 0) {
      return 0;
    }
    const { count } = await this.db.media.createMany({
      data: [...items],
      skipDuplicates: true,
    });
    // Attribution follows Commons: existing rows get the current metadata (hidden stays as is).
    await this.db.$transaction(
      items.map(({ entityType, entityId, role, file, ...metadata }) =>
        this.db.media.updateMany({
          where: { entityType, entityId, role, file },
          data: { ...metadata, fetchedAt: new Date() },
        }),
      ),
    );
    return count;
  }

  async deleteFor(
    ref: EntityRef,
    options: { includeHidden: boolean },
  ): Promise<number> {
    const { count } = await this.db.media.deleteMany({
      where: {
        ...entityWhere(ref),
        ...(options.includeHidden ? {} : { hidden: false }),
      },
    });
    return count;
  }
}

@Injectable()
export class PrismaExtractionCache extends ExtractionCache {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async get(key: string): Promise<CachedExtraction | null> {
    const row = await this.db.llmExtraction.findUnique({ where: { key } });
    const extraction = row ? sectionFromOutput(row.output) : null;
    return row && extraction ? { extraction, usage: cachedUsage(row) } : null;
  }

  async put(
    key: string,
    entry: CachedExtraction & { promptVersion: string; model: string },
  ): Promise<void> {
    await this.upsert(
      key,
      entry,
      entry.extraction as unknown as Prisma.InputJsonObject,
    );
  }

  async getProfile(key: string): Promise<CachedProfile | null> {
    const row = await this.db.llmExtraction.findUnique({ where: { key } });
    const profile = row ? profileFromOutput(row.output) : null;
    return row && profile ? { profile, usage: cachedUsage(row) } : null;
  }

  async putProfile(
    key: string,
    entry: CachedProfile & { promptVersion: string; model: string },
  ): Promise<void> {
    await this.upsert(
      key,
      entry,
      profileOutput(entry.profile) as unknown as Prisma.InputJsonObject,
    );
  }

  private async upsert(
    key: string,
    entry: { usage: LlmUsage; promptVersion: string; model: string },
    output: Prisma.InputJsonObject,
  ): Promise<void> {
    const data = {
      promptVersion: entry.promptVersion,
      model: entry.model,
      output,
      inputTokens: entry.usage.inputTokens + entry.usage.cacheWriteTokens,
      outputTokens: entry.usage.outputTokens,
      cacheReadTokens: entry.usage.cacheReadTokens,
      costUsd: new Prisma.Decimal(entry.usage.costUsd.toFixed(6)),
    };
    await this.db.llmExtraction.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
  }
}

function cachedUsage(row: {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costUsd: Prisma.Decimal;
}): LlmUsage {
  return {
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    cacheReadTokens: row.cacheReadTokens,
    cacheWriteTokens: 0,
    costUsd: row.costUsd.toNumber(),
  };
}

/** Same as the DB CHECK on last_error. */
const MAX_SOURCE_ERROR_CHARS = 500;

/** Highest `sort` the DB CHECK allows (smallint range). */
const MAX_SOURCE_SORT = 32767;

/** P2002: the insert hit a unique constraint (for sources: the URL). */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function readData(read: SourceRead): {
  lastReadAt: Date;
  lastStatus: string;
  lastError: string | null;
} {
  return {
    lastReadAt: read.at,
    lastStatus: read.status,
    lastError:
      read.error === null ? null : read.error.slice(0, MAX_SOURCE_ERROR_CHARS),
  };
}

const SOURCE_ORDER: Prisma.SyncSourceOrderByWithRelationInput[] = [
  { sort: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class PrismaSyncSourceRepository extends SyncSourceRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async list(): Promise<SyncSource[]> {
    const rows = await this.db.syncSource.findMany({ orderBy: SOURCE_ORDER });
    return rows.map(toSyncSource);
  }

  async listEnabled(): Promise<SyncSource[]> {
    const rows = await this.db.syncSource.findMany({
      where: { enabled: true },
      orderBy: SOURCE_ORDER,
    });
    return rows.map(toSyncSource);
  }

  async findById(id: string): Promise<SyncSource | null> {
    const row = await this.db.syncSource.findUnique({ where: { id } });
    return row ? toSyncSource(row) : null;
  }

  async create(source: NewSource): Promise<SyncSource> {
    const { _max } = await this.db.syncSource.aggregate({
      _max: { sort: true },
    });
    const sort =
      _max.sort === null ? 0 : Math.min(_max.sort + 1, MAX_SOURCE_SORT);
    try {
      const row = await this.db.syncSource.create({
        data: { url: source.url, label: source.label, sort },
      });
      return toSyncSource(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new SourceExistsError();
      }
      throw error;
    }
  }

  async update(id: string, patch: SyncSourcePatch): Promise<SyncSource | null> {
    const data: Prisma.SyncSourceUpdateManyMutationInput = {
      ...(patch.label !== undefined ? { label: patch.label } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.sort !== undefined ? { sort: patch.sort } : {}),
    };
    if (Object.keys(data).length > 0) {
      const { count } = await this.db.syncSource.updateMany({
        where: { id },
        data,
      });
      if (count === 0) {
        return null;
      }
    }
    return this.findById(id);
  }

  async delete(id: string): Promise<boolean> {
    const { count } = await this.db.syncSource.deleteMany({ where: { id } });
    return count > 0;
  }

  async markRead(id: string, read: SourceRead): Promise<void> {
    await this.db.syncSource.updateMany({
      where: { id },
      data: readData(read),
    });
  }
}

@Injectable()
export class PrismaEntitySourceRepository extends EntitySourceRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async listFor(ref: EntityRef): Promise<EntitySource[]> {
    const rows = await this.db.entitySource.findMany({
      where: entityWhere(ref),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toEntitySource);
  }

  count(ref: EntityRef): Promise<number> {
    return this.db.entitySource.count({ where: entityWhere(ref) });
  }

  async create(ref: EntityRef, source: NewSource): Promise<EntitySource> {
    try {
      const row = await this.db.entitySource.create({
        data: { ...entityWhere(ref), url: source.url, label: source.label },
      });
      return toEntitySource(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new SourceExistsError();
      }
      throw error;
    }
  }

  async createWithinLimit(
    ref: EntityRef,
    source: NewSource,
    max: number,
  ): Promise<EntitySource | 'limit'> {
    try {
      return await this.db.$transaction(async (tx) => {
        // Serialises count + insert per record until commit, across instances.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${entityLockKey('entity-sources', ref)}, 0))`;
        const count = await tx.entitySource.count({ where: entityWhere(ref) });
        if (count >= max) {
          return 'limit' as const;
        }
        const row = await tx.entitySource.create({
          data: { ...entityWhere(ref), url: source.url, label: source.label },
        });
        return toEntitySource(row);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new SourceExistsError();
      }
      throw error;
    }
  }

  async delete(ref: EntityRef, id: string): Promise<boolean> {
    const { count } = await this.db.entitySource.deleteMany({
      where: { ...entityWhere(ref), id },
    });
    return count > 0;
  }

  async deleteFor(ref: EntityRef): Promise<number> {
    const { count } = await this.db.entitySource.deleteMany({
      where: entityWhere(ref),
    });
    return count;
  }

  async markRead(id: string, read: SourceRead): Promise<void> {
    await this.db.entitySource.updateMany({
      where: { id },
      data: readData(read),
    });
  }
}
