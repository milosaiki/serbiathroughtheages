// PORTS: persistence for runs, suggestions, wiki links, media and sources, plus the cross-instance run lock.
import type {
  EntitySource,
  MediaImage,
  SourceReadStatus,
  Suggestion,
  SyncEntityType,
  SyncRun,
  SyncSource,
  SyncRunScope,
  SyncRunStats,
  SyncRunStatus,
  SyncTrigger,
  WikiLinkMethod,
} from '@srb/contracts';
import type { EntityRef } from '../../domain/sync-entity.js';
import type {
  NewSuggestion,
  SuggestionCursor,
  SuggestionFilter,
} from '../../domain/suggestion.js';

export abstract class SyncRunRepository {
  abstract create(input: {
    trigger: SyncTrigger;
    triggeredBy: string | null;
    llmEnabled: boolean;
    /** The one record a per-record run covers; null for a full run. */
    scope: SyncRunScope | null;
  }): Promise<SyncRun>;
  /** Progress while running, so the admin's polling shows live counts. */
  abstract saveStats(id: string, stats: SyncRunStats): Promise<void>;
  abstract finish(
    id: string,
    result: {
      status: Exclude<SyncRunStatus, 'running'>;
      stats: SyncRunStats;
      error: string | null;
    },
  ): Promise<void>;
  abstract findById(id: string): Promise<SyncRun | null>;
  /** Newest first. With a scope, only the runs that covered that record; without, every run. */
  abstract listLatest(limit: number, scope?: SyncRunScope): Promise<SyncRun[]>;
  /** Marks `running` rows (optionally only those started before `startedBefore`) failed. Returns the count. */
  abstract failRunning(error: string, startedBefore?: Date): Promise<number>;
}

export abstract class SuggestionRepository {
  /** Inserts, skipping any whose fingerprint exists in any status. Returns how many were created. */
  abstract insertMany(
    runId: string,
    items: readonly NewSuggestion[],
  ): Promise<number>;
  /**
   * Stores one run's batch atomically (one transaction): revives, supersedes, then inserts like
   * `insertMany`. For each slot:
   * - revive: its `keepFingerprints` rows that are `field`, origin `llm`, `superseded` and have no
   *   `decidedBy` become pending again. Only a newer proposal supersedes with `decidedBy` null; a
   *   stale accept (unclaim 'superseded') keeps the admin, so a stale row is never revived.
   * - supersede: pending `field`, origin `llm` rows for the slot's entity and field whose
   *   fingerprint is not in `keepFingerprints` become superseded (`decidedBy` null).
   * Returns how many suggestions were created.
   */
  abstract saveBatch(
    runId: string,
    items: readonly NewSuggestion[],
    slots: readonly SupersedeSlot[],
  ): Promise<number>;
  abstract findById(id: string): Promise<Suggestion | null>;
  /** created_at desc, id desc, strictly after `after`. */
  abstract list(
    filter: SuggestionFilter,
    after: SuggestionCursor | null,
    limit: number,
  ): Promise<Suggestion[]>;
  abstract countPending(): Promise<number>;
  /** Moves a pending suggestion to a final status. Null when it was no longer pending (lost a race). */
  abstract decide(
    id: string,
    status: 'accepted' | 'rejected' | 'superseded',
    decidedBy: string | null,
  ): Promise<Suggestion | null>;
  /**
   * Accept, step 1: atomically pending → accepted (decidedBy, decidedAt set) before anything is
   * written. Null when it was no longer pending, so of two concurrent accepts only one proceeds.
   */
  abstract claim(id: string, decidedBy: string): Promise<Suggestion | null>;
  /**
   * Undoes a claim whose write failed: 'pending' clears decidedAt/decidedBy; 'superseded' (the
   * suggestion was stale) keeps decidedBy, which marks it as superseded by an admin, not by a newer
   * proposal. Only touches an `accepted` row.
   */
  abstract unclaim(id: string, to: 'pending' | 'superseded'): Promise<void>;
  /** Other pending link suggestions for an entity become superseded once it is linked. */
  abstract supersedePendingLinks(
    ref: EntityRef,
    exceptId: string | null,
  ): Promise<void>;
  abstract deletePendingFor(ref: EntityRef): Promise<number>;
}

/** One (entity, field) slot a batch's Claude-drafted field suggestions replace, with their fingerprints. */
export type SupersedeSlot = {
  readonly ref: EntityRef;
  readonly field: string;
  readonly keepFingerprints: readonly string[];
};

export type WikiLinkRecord = {
  readonly entityType: SyncEntityType;
  readonly entityId: string;
  readonly wikipediaTitle: string;
  readonly wikidataId: string | null;
  readonly method: WikiLinkMethod;
  readonly lastSyncedAt: Date | null;
};

export abstract class WikiLinkRepository {
  abstract find(ref: EntityRef): Promise<WikiLinkRecord | null>;
  abstract listAll(): Promise<WikiLinkRecord[]>;
  /** Insert or replace by (entityType, entityId). */
  abstract save(link: WikiLinkRecord): Promise<WikiLinkRecord>;
  /** Sets wikidataId (when given) and lastSyncedAt on existing links. */
  abstract markSynced(
    updates: readonly { ref: EntityRef; wikidataId: string | null }[],
    at: Date,
  ): Promise<void>;
  abstract delete(ref: EntityRef): Promise<boolean>;
}

export type NewMedia = Omit<MediaImage, 'id' | 'hidden' | 'fetchedAt'>;

export abstract class MediaRepository {
  /** Including hidden ones, oldest first. */
  abstract listFor(ref: EntityRef): Promise<MediaImage[]>;
  abstract setHidden(id: string, hidden: boolean): Promise<MediaImage | null>;
  /**
   * Inserts (entity, role, file) rows not yet stored and refreshes the Commons metadata (URLs, size,
   * license, attribution) of those already stored. `hidden` is never touched, so a hidden row is
   * never re-attached. Returns how many were created.
   */
  abstract insertMissing(items: readonly NewMedia[]): Promise<number>;
  /** Hidden rows survive unless `includeHidden`, so the job never re-attaches an image an admin hid. */
  abstract deleteFor(
    ref: EntityRef,
    options: { includeHidden: boolean },
  ): Promise<number>;
}

/** A source's URL and optional label, as an admin adds it. */
export type NewSource = { readonly url: string; readonly label: string | null };

/** Outcome of reading a source once. `error` is a safe message (max 500 chars), null on success. */
export type SourceRead = {
  readonly status: SourceReadStatus;
  readonly error: string | null;
  readonly at: Date;
};

export type SyncSourcePatch = {
  readonly label?: string | null;
  readonly enabled?: boolean;
  readonly sort?: number;
};

/** Global sources a full run reads (sync_sources). */
export abstract class SyncSourceRepository {
  /** `sort` asc, then oldest first. */
  abstract list(): Promise<SyncSource[]>;
  /** The enabled ones, in `list()` order. */
  abstract listEnabled(): Promise<SyncSource[]>;
  abstract findById(id: string): Promise<SyncSource | null>;
  /** Appended after the current last (`sort` = max + 1). Throws SourceExistsError for a URL already listed. */
  abstract create(source: NewSource): Promise<SyncSource>;
  /** Null when there is no such source. */
  abstract update(
    id: string,
    patch: SyncSourcePatch,
  ): Promise<SyncSource | null>;
  abstract delete(id: string): Promise<boolean>;
  abstract markRead(id: string, read: SourceRead): Promise<void>;
}

/** Extra source URLs per record (entity_sources), read by that record's per-record sync. */
export abstract class EntitySourceRepository {
  /** Oldest first. */
  abstract listFor(ref: EntityRef): Promise<EntitySource[]>;
  abstract count(ref: EntityRef): Promise<number>;
  /** Throws SourceExistsError when the record already has this URL. */
  abstract create(ref: EntityRef, source: NewSource): Promise<EntitySource>;
  /**
   * `create`, unless the record already has `max` sources: then 'limit'. The count and the insert
   * are serialised per record (in Postgres a transaction-scoped advisory lock on the record), so
   * concurrent adds can't both pass the check.
   */
  abstract createWithinLimit(
    ref: EntityRef,
    source: NewSource,
    max: number,
  ): Promise<EntitySource | 'limit'>;
  /** False when the record has no source with this id. */
  abstract delete(ref: EntityRef, id: string): Promise<boolean>;
  abstract deleteFor(ref: EntityRef): Promise<number>;
  abstract markRead(id: string, read: SourceRead): Promise<void>;
}

export type SyncLockHandle = { release(): Promise<void> };

/** One run at a time across instances (a Postgres advisory lock in production). */
export abstract class SyncLock {
  /** Null when another holder has it. */
  abstract tryAcquire(): Promise<SyncLockHandle | null>;
}

/**
 * Serialises read-modify-write of one curated record (an accept reads the whole entity, patches it
 * and writes it back), across instances: a Postgres advisory lock in production.
 */
export abstract class EntityWriteLock {
  /** Runs `fn` while holding the record's lock, waiting for it if another holder has it. */
  abstract withLock<T>(ref: EntityRef, fn: () => Promise<T>): Promise<T>;
}

/** Operational log for the background job (application code stays framework-free). */
export abstract class SyncLog {
  abstract info(message: string): void;
  abstract warn(message: string): void;
  abstract error(message: string): void;
}
