// In-memory adapters for the wiki-sync ports. Used by the unit tests (with `new`) and bound into the e2e app.
import { randomUUID } from 'node:crypto';
import {
  type EntitySource,
  type MediaImage,
  sourceKindOf,
  type Suggestion,
  type SyncRun,
  type SyncRunScope,
  type SyncRunStats,
  type SyncSource,
} from '@srb/contracts';
import {
  ArticleExtractor,
  type CachedExtraction,
  type CachedProfile,
  ExtractionCache,
  type ExtractionOutcome,
  type ProfileInput,
  type ProfileOutcome,
  type SectionInput,
} from '../../src/modules/wiki-sync/application/ports/article-extractor.port.js';
import { PublicAtlas } from '../../src/modules/wiki-sync/application/ports/public-atlas.port.js';
import {
  EntitySourceRepository,
  EntityWriteLock,
  MediaRepository,
  type NewMedia,
  type NewSource,
  type SourceRead,
  SuggestionRepository,
  type SupersedeSlot,
  SyncLock,
  type SyncLockHandle,
  SyncLog,
  SyncRunRepository,
  type SyncSourcePatch,
  SyncSourceRepository,
  type WikiLinkRecord,
  WikiLinkRepository,
} from '../../src/modules/wiki-sync/application/ports/repositories.port.js';
import {
  type WebPage,
  WebPageClient,
  WebPageError,
} from '../../src/modules/wiki-sync/application/ports/web-page.port.js';
import {
  type ArticleSource,
  type CommonsImage,
  CommonsClient,
  type PageSummary,
  WikidataClient,
  WikipediaClient,
} from '../../src/modules/wiki-sync/application/ports/wikimedia.ports.js';
import type {
  Extraction,
  ProfileExtraction,
} from '../../src/modules/wiki-sync/domain/extraction.js';
import { normalizeFileName } from '../../src/modules/wiki-sync/domain/media-rules.js';
import type {
  NewSuggestion,
  SuggestionCursor,
  SuggestionFilter,
} from '../../src/modules/wiki-sync/domain/suggestion.js';
import {
  type EntityRef,
  refKey,
} from '../../src/modules/wiki-sync/domain/sync-entity.js';
import {
  emptyStats,
  type LlmUsage,
} from '../../src/modules/wiki-sync/domain/sync-run.js';
import { SourceExistsError } from '../../src/modules/wiki-sync/domain/wiki-sync.errors.js';
import type {
  ResolvedPage,
  WikidataFacts,
} from '../../src/modules/wiki-sync/domain/wiki-page.js';

/** A clock that ticks 1 ms per call, so ordering by time is deterministic. */
export class TickingClock {
  constructor(private ms = Date.parse('2026-11-15T10:00:00.000Z')) {}

  now(): Date {
    this.ms += 1;
    return new Date(this.ms);
  }
}

export class InMemorySyncRunRepository extends SyncRunRepository {
  readonly rows = new Map<string, SyncRun>();

  constructor(private readonly clock = new TickingClock()) {
    super();
  }

  create(input: {
    trigger: SyncRun['trigger'];
    triggeredBy: string | null;
    llmEnabled: boolean;
    scope: SyncRunScope | null;
  }): Promise<SyncRun> {
    if ([...this.rows.values()].some((r) => r.status === 'running')) {
      return Promise.reject(
        new Error('unique violation: sync_runs_one_running_key'),
      );
    }
    const run: SyncRun = {
      id: randomUUID(),
      ...input,
      status: 'running',
      startedAt: this.clock.now().toISOString(),
      finishedAt: null,
      stats: emptyStats(),
      error: null,
    };
    this.rows.set(run.id, run);
    return Promise.resolve(structuredClone(run));
  }

  saveStats(id: string, stats: SyncRunStats): Promise<void> {
    const run = this.rows.get(id);
    if (run?.status === 'running') {
      this.rows.set(id, { ...run, stats: structuredClone(stats) });
    }
    return Promise.resolve();
  }

  finish(
    id: string,
    result: {
      status: Exclude<SyncRun['status'], 'running'>;
      stats: SyncRunStats;
      error: string | null;
    },
  ): Promise<void> {
    const run = this.rows.get(id);
    if (run) {
      this.rows.set(id, {
        ...run,
        ...structuredClone(result),
        finishedAt: this.clock.now().toISOString(),
      });
    }
    return Promise.resolve();
  }

  findById(id: string): Promise<SyncRun | null> {
    const run = this.rows.get(id);
    return Promise.resolve(run ? structuredClone(run) : null);
  }

  listLatest(limit: number, scope?: SyncRunScope): Promise<SyncRun[]> {
    const runs = [...this.rows.values()]
      .filter(
        (r) =>
          !scope ||
          (r.scope?.entityType === scope.entityType &&
            r.scope.entityId === scope.entityId),
      )
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return Promise.resolve(structuredClone(runs.slice(0, limit)));
  }

  failRunning(error: string, startedBefore?: Date): Promise<number> {
    let count = 0;
    for (const run of this.rows.values()) {
      if (
        run.status === 'running' &&
        (!startedBefore || Date.parse(run.startedAt) < startedBefore.getTime())
      ) {
        this.rows.set(run.id, {
          ...run,
          status: 'failed',
          error,
          finishedAt: this.clock.now().toISOString(),
        });
        count += 1;
      }
    }
    return Promise.resolve(count);
  }
}

export class InMemorySuggestionRepository extends SuggestionRepository {
  readonly rows = new Map<string, Suggestion & { fingerprint: string }>();

  constructor(private readonly clock = new TickingClock()) {
    super();
  }

  /** Like the DB: one timestamp per statement, duplicates by fingerprint skipped in any status. */
  insertMany(runId: string, items: readonly NewSuggestion[]): Promise<number> {
    const createdAt = this.clock.now().toISOString();
    const known = new Set([...this.rows.values()].map((r) => r.fingerprint));
    let created = 0;
    for (const item of items) {
      if (known.has(item.fingerprint)) {
        continue;
      }
      known.add(item.fingerprint);
      const row = {
        ...structuredClone(item),
        id: randomUUID(),
        runId,
        status: 'pending',
        createdAt,
        decidedAt: null,
        decidedBy: null,
      };
      this.rows.set(row.id, row as Suggestion & { fingerprint: string });
      created += 1;
    }
    return Promise.resolve(created);
  }

  findById(id: string): Promise<Suggestion | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? this.public(row) : null);
  }

  list(
    filter: SuggestionFilter,
    after: SuggestionCursor | null,
    limit: number,
  ): Promise<Suggestion[]> {
    const rows = [...this.rows.values()]
      .filter(
        (r) =>
          r.status === filter.status &&
          (!filter.kind || r.kind === filter.kind) &&
          (!filter.entityType || r.entityType === filter.entityType) &&
          (!filter.entityId || r.entityId === filter.entityId) &&
          (!filter.runId || r.runId === filter.runId),
      )
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
      )
      .filter(
        (r) =>
          !after ||
          r.createdAt < after.createdAt ||
          (r.createdAt === after.createdAt && r.id < after.id),
      );
    return Promise.resolve(rows.slice(0, limit).map((r) => this.public(r)));
  }

  countPending(): Promise<number> {
    return Promise.resolve(
      [...this.rows.values()].filter((r) => r.status === 'pending').length,
    );
  }

  decide(
    id: string,
    status: 'accepted' | 'rejected' | 'superseded',
    decidedBy: string | null,
  ): Promise<Suggestion | null> {
    const row = this.rows.get(id);
    if (!row || row.status !== 'pending') {
      return Promise.resolve(null);
    }
    const next = {
      ...row,
      status,
      decidedAt: this.clock.now().toISOString(),
      decidedBy,
    };
    this.rows.set(id, next);
    return Promise.resolve(this.public(next));
  }

  supersedePendingLinks(
    ref: EntityRef,
    exceptId: string | null,
  ): Promise<void> {
    for (const row of this.rows.values()) {
      if (
        row.kind === 'link' &&
        row.status === 'pending' &&
        row.entityType === ref.entityType &&
        row.entityId === ref.entityId &&
        row.id !== exceptId
      ) {
        this.rows.set(row.id, {
          ...row,
          status: 'superseded',
          decidedAt: this.clock.now().toISOString(),
        });
      }
    }
    return Promise.resolve();
  }

  /** Same rules as the Prisma adapter; synchronous, so atomic like its transaction. */
  saveBatch(
    runId: string,
    items: readonly NewSuggestion[],
    slots: readonly SupersedeSlot[],
  ): Promise<number> {
    for (const slot of slots) {
      const keep = new Set(slot.keepFingerprints);
      for (const row of this.rows.values()) {
        const llmFieldOfSlot =
          row.kind === 'field' &&
          row.origin === 'llm' &&
          row.entityType === slot.ref.entityType &&
          row.entityId === slot.ref.entityId;
        if (!llmFieldOfSlot) {
          continue;
        }
        if (
          row.status === 'superseded' &&
          row.decidedBy === null &&
          keep.has(row.fingerprint)
        ) {
          this.rows.set(row.id, { ...row, status: 'pending', decidedAt: null });
          continue;
        }
        if (
          row.status === 'pending' &&
          row.proposal.field === slot.field &&
          !keep.has(row.fingerprint)
        ) {
          this.rows.set(row.id, {
            ...row,
            status: 'superseded',
            decidedAt: this.clock.now().toISOString(),
            decidedBy: null,
          });
        }
      }
    }
    return this.insertMany(runId, items);
  }

  claim(id: string, decidedBy: string): Promise<Suggestion | null> {
    return this.decide(id, 'accepted', decidedBy);
  }

  unclaim(id: string, to: 'pending' | 'superseded'): Promise<void> {
    const row = this.rows.get(id);
    if (row?.status === 'accepted') {
      this.rows.set(
        id,
        to === 'pending'
          ? { ...row, status: 'pending', decidedAt: null, decidedBy: null }
          : {
              ...row,
              status: 'superseded',
              decidedAt: this.clock.now().toISOString(),
            },
      );
    }
    return Promise.resolve();
  }

  deletePendingFor(ref: EntityRef): Promise<number> {
    let count = 0;
    for (const row of this.rows.values()) {
      if (
        row.status === 'pending' &&
        row.entityType === ref.entityType &&
        row.entityId === ref.entityId
      ) {
        this.rows.delete(row.id);
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  /** Test helper: every row, any status. */
  all(): (Suggestion & { fingerprint: string })[] {
    return [...this.rows.values()];
  }

  private public(row: Suggestion & { fingerprint: string }): Suggestion {
    const { fingerprint: _fingerprint, ...rest } = structuredClone(row);
    return rest as Suggestion;
  }
}

export class InMemoryWikiLinkRepository extends WikiLinkRepository {
  readonly rows = new Map<string, WikiLinkRecord>();

  find(ref: EntityRef): Promise<WikiLinkRecord | null> {
    return Promise.resolve(this.rows.get(refKey(ref)) ?? null);
  }

  listAll(): Promise<WikiLinkRecord[]> {
    return Promise.resolve([...this.rows.values()]);
  }

  save(link: WikiLinkRecord): Promise<WikiLinkRecord> {
    this.rows.set(refKey(link), { ...link });
    return Promise.resolve({ ...link });
  }

  markSynced(
    updates: readonly { ref: EntityRef; wikidataId: string | null }[],
    at: Date,
  ): Promise<void> {
    for (const update of updates) {
      const link = this.rows.get(refKey(update.ref));
      if (link) {
        this.rows.set(refKey(update.ref), {
          ...link,
          lastSyncedAt: at,
          wikidataId: update.wikidataId ?? link.wikidataId,
        });
      }
    }
    return Promise.resolve();
  }

  delete(ref: EntityRef): Promise<boolean> {
    return Promise.resolve(this.rows.delete(refKey(ref)));
  }
}

export class InMemoryMediaRepository extends MediaRepository {
  readonly rows: MediaImage[] = [];

  listFor(ref: EntityRef): Promise<MediaImage[]> {
    return Promise.resolve(
      this.rows.filter(
        (m) => m.entityType === ref.entityType && m.entityId === ref.entityId,
      ),
    );
  }

  setHidden(id: string, hidden: boolean): Promise<MediaImage | null> {
    const row = this.rows.find((m) => m.id === id);
    if (!row) {
      return Promise.resolve(null);
    }
    row.hidden = hidden;
    return Promise.resolve({ ...row });
  }

  insertMissing(items: readonly NewMedia[]): Promise<number> {
    let created = 0;
    for (const item of items) {
      const existing = this.rows.find(
        (m) =>
          m.entityType === item.entityType &&
          m.entityId === item.entityId &&
          m.role === item.role &&
          m.file === item.file,
      );
      if (existing) {
        Object.assign(existing, item); // refresh metadata, keep id and hidden
        continue;
      }
      this.rows.push({
        ...item,
        id: randomUUID(),
        hidden: false,
        fetchedAt: new Date().toISOString(),
      });
      created += 1;
    }
    return Promise.resolve(created);
  }

  deleteFor(
    ref: EntityRef,
    options: { includeHidden: boolean },
  ): Promise<number> {
    const before = this.rows.length;
    const kept = this.rows.filter(
      (m) =>
        !(
          m.entityType === ref.entityType &&
          m.entityId === ref.entityId &&
          (options.includeHidden || !m.hidden)
        ),
    );
    this.rows.splice(0, this.rows.length, ...kept);
    return Promise.resolve(before - kept.length);
  }
}

/** Counts the refreshes the use cases asked for. */
export class RecordingPublicAtlas extends PublicAtlas {
  refreshes = 0;

  mediaChanged(): void {
    this.refreshes += 1;
  }
}

export class InMemoryExtractionCache extends ExtractionCache {
  readonly entries = new Map<string, CachedExtraction>();
  gets = 0;

  get(key: string): Promise<CachedExtraction | null> {
    this.gets += 1;
    return Promise.resolve(this.entries.get(key) ?? null);
  }

  put(key: string, entry: CachedExtraction): Promise<void> {
    this.entries.set(key, { extraction: entry.extraction, usage: entry.usage });
    return Promise.resolve();
  }

  /** Kept apart from `entries`, like the discriminator in the real table. */
  readonly profiles = new Map<string, CachedProfile>();
  profileGets = 0;

  getProfile(key: string): Promise<CachedProfile | null> {
    this.profileGets += 1;
    return Promise.resolve(this.profiles.get(key) ?? null);
  }

  putProfile(key: string, entry: CachedProfile): Promise<void> {
    this.profiles.set(key, { profile: entry.profile, usage: entry.usage });
    return Promise.resolve();
  }
}

/** One holder at a time, like the advisory lock. */
export class FakeSyncLock extends SyncLock {
  held = false;

  tryAcquire(): Promise<SyncLockHandle | null> {
    if (this.held) {
      return Promise.resolve(null);
    }
    this.held = true;
    return Promise.resolve({
      release: () => {
        this.held = false;
        return Promise.resolve();
      },
    });
  }
}

/** Serialises callers per record, like the advisory lock: each waits for the previous holder. */
export class InMemoryEntityWriteLock extends EntityWriteLock {
  /** Every key taken, in order (`<type>:<id>`). */
  readonly acquired: string[] = [];
  private readonly tails = new Map<string, Promise<void>>();

  async withLock<T>(ref: EntityRef, fn: () => Promise<T>): Promise<T> {
    const key = refKey(ref);
    const previous = this.tails.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    this.tails.set(key, tail);
    await previous;
    this.acquired.push(key);
    try {
      return await fn();
    } finally {
      release();
      if (this.tails.get(key) === tail) {
        this.tails.delete(key);
      }
    }
  }
}

export class SilentSyncLog extends SyncLog {
  readonly lines: string[] = [];

  info(message: string): void {
    this.lines.push(`info ${message}`);
  }

  warn(message: string): void {
    this.lines.push(`warn ${message}`);
  }

  error(message: string): void {
    this.lines.push(`error ${message}`);
  }
}

/** A deferred promise, to hold a run open (e2e 409 test). */
export function gate(): { promise: Promise<void>; open: () => void } {
  let open: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

export type FakePage = Partial<Omit<ResolvedPage, 'query'>> & { title: string };

export class FakeWikipediaClient extends WikipediaClient {
  /** Requested title → page (redirects are modelled by giving a different `title`). Unknown titles are missing. */
  readonly pages = new Map<string, FakePage>();
  readonly sectionLinks = new Map<number, string[]>();
  readonly summaries = new Map<string, PageSummary>();
  readonly resolveCalls: string[][] = [];
  /** Articles by requested title; any other title gets `article`. */
  readonly articles = new Map<string, ArticleSource>();
  readonly articleCalls: string[] = [];
  articleGate: Promise<void> | null = null;
  failArticle = false;

  constructor(public article: ArticleSource) {
    super();
  }

  async getArticle(title: string): Promise<ArticleSource> {
    this.articleCalls.push(title);
    if (this.articleGate) {
      await this.articleGate;
    }
    if (this.failArticle) {
      throw new Error('en.wikipedia.org/w/api.php: HTTP 503 after 4 attempts');
    }
    return structuredClone(this.articles.get(title) ?? this.article);
  }

  getSectionLinks(_title: string, index: number): Promise<string[]> {
    return Promise.resolve(this.sectionLinks.get(index) ?? []);
  }

  resolveTitles(titles: readonly string[]): Promise<Map<string, ResolvedPage>> {
    this.resolveCalls.push([...titles]);
    const result = new Map<string, ResolvedPage>();
    for (const query of titles) {
      const page = this.pages.get(query);
      result.set(query, {
        query,
        title: page?.title ?? query,
        exists: page !== undefined && page.exists !== false,
        redirected: page !== undefined && page.title !== query,
        fragment: page?.fragment ?? null,
        disambiguation: page?.disambiguation ?? false,
        wikidataId: page?.wikidataId ?? null,
        pageImage: page?.pageImage ?? null,
      });
    }
    return Promise.resolve(result);
  }

  getSummary(title: string): Promise<PageSummary | null> {
    return Promise.resolve(this.summaries.get(title) ?? null);
  }
}

export function facts(
  id: string,
  partial: Partial<WikidataFacts> = {},
): WikidataFacts {
  return {
    id,
    instanceOf: [],
    coordinates: null,
    pointInTime: null,
    startYear: null,
    endYear: null,
    birthYear: null,
    deathYear: null,
    image: null,
    coatsOfArms: [],
    flags: [],
    cyrillicNames: [],
    ...partial,
  };
}

export class FakeWikidataClient extends WikidataClient {
  readonly items = new Map<string, WikidataFacts>();
  /** Batches (1-based, in call order) that fail with HTTP 503. */
  readonly failBatches = new Set<number>();
  calls = 0;

  getFacts(ids: readonly string[]): Promise<Map<string, WikidataFacts>> {
    this.calls += 1;
    if (this.failBatches.has(this.calls)) {
      return Promise.reject(
        new Error('www.wikidata.org/w/api.php: HTTP 503 after 4 attempts'),
      );
    }
    return Promise.resolve(
      new Map(
        ids.flatMap((id) =>
          this.items.has(id) ? [[id, this.items.get(id) as WikidataFacts]] : [],
        ),
      ),
    );
  }
}

export function commonsImage(
  file: string,
  partial: Partial<CommonsImage> = {},
): CommonsImage {
  const name = normalizeFileName(file);
  const path = encodeURIComponent(name.replace(/ /g, '_'));
  return {
    file: name,
    descriptionUrl: `https://commons.wikimedia.org/wiki/File:${path}`,
    url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${path}`,
    thumbUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${path}/640px-${path}`,
    width: 1200,
    height: 800,
    mime: 'image/jpeg',
    licenseShortName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    nonFree: false,
    artistHtml:
      '<a href="//commons.wikimedia.org/wiki/User:Example">Example</a>',
    creditHtml: 'Own work',
    ...partial,
  };
}

export class FakeCommonsClient extends CommonsClient {
  readonly images = new Map<string, CommonsImage>();

  getImages(files: readonly string[]): Promise<Map<string, CommonsImage>> {
    const names = files.map(normalizeFileName);
    return Promise.resolve(
      new Map(
        names.flatMap((n) =>
          this.images.has(n) ? [[n, this.images.get(n) as CommonsImage]] : [],
        ),
      ),
    );
  }
}

export const ZERO_USAGE: LlmUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
};

/** Scripted extractor: returns the outcome registered for a heading, else empty arrays. */
export class FakeArticleExtractor extends ArticleExtractor {
  readonly promptVersion = 'extract-section.test';
  readonly model = 'claude-test';
  readonly outcomes = new Map<string, ExtractionOutcome>();
  readonly calls: SectionInput[] = [];

  constructor(readonly enabled: boolean) {
    super();
  }

  respond(
    heading: string,
    extraction: Extraction,
    usage: Partial<LlmUsage> = {},
  ): void {
    this.outcomes.set(heading, {
      kind: 'ok',
      extraction,
      usage: {
        ...ZERO_USAGE,
        inputTokens: 1000,
        outputTokens: 200,
        costUsd: 0.008,
        ...usage,
      },
    });
  }

  extract(section: SectionInput): Promise<ExtractionOutcome> {
    this.calls.push(section);
    return Promise.resolve(
      this.outcomes.get(section.heading) ?? {
        kind: 'ok',
        extraction: { events: [], entities: [] },
        usage: {
          ...ZERO_USAGE,
          inputTokens: 500,
          outputTokens: 20,
          costUsd: 0.0024,
        },
      },
    );
  }

  readonly profilePromptVersion = 'extract-profile.test';
  /** Returned by every extractProfile call; defaults to an empty ok profile. */
  profileOutcome: ProfileOutcome = {
    kind: 'ok',
    profile: { fields: [], items: [], events: [] },
    usage: {
      ...ZERO_USAGE,
      inputTokens: 12000,
      outputTokens: 600,
      costUsd: 0.06,
    },
  };
  readonly profileCalls: ProfileInput[] = [];

  /** Script an ok outcome carrying this profile. */
  respondProfile(
    profile: ProfileExtraction,
    usage: Partial<LlmUsage> = {},
  ): void {
    this.profileOutcome = {
      kind: 'ok',
      profile,
      usage: {
        ...ZERO_USAGE,
        inputTokens: 12000,
        outputTokens: 600,
        costUsd: 0.06,
        ...usage,
      },
    };
  }

  extractProfile(input: ProfileInput): Promise<ProfileOutcome> {
    this.profileCalls.push(input);
    return Promise.resolve(this.profileOutcome);
  }
}

/** The source the migration seeds. */
export const HISTORY_OF_SERBIA_URL =
  'https://en.wikipedia.org/wiki/History_of_Serbia';

function readFields(read: SourceRead) {
  return {
    lastReadAt: read.at.toISOString(),
    lastStatus: read.status,
    lastError: read.error === null ? null : read.error.slice(0, 500),
  };
}

/** Like the table: unique URL, `sort` = max + 1 on create, listed by sort then created_at. */
export class InMemorySyncSourceRepository extends SyncSourceRepository {
  readonly rows = new Map<string, SyncSource>();

  constructor(
    seed: readonly NewSource[] = [],
    private readonly clock = new TickingClock(),
  ) {
    super();
    for (const source of seed) {
      void this.create(source);
    }
  }

  list(): Promise<SyncSource[]> {
    const rows = [...this.rows.values()].sort(
      (a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt),
    );
    return Promise.resolve(structuredClone(rows));
  }

  async listEnabled(): Promise<SyncSource[]> {
    return (await this.list()).filter((s) => s.enabled);
  }

  findById(id: string): Promise<SyncSource | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? structuredClone(row) : null);
  }

  create(source: NewSource): Promise<SyncSource> {
    const rows = [...this.rows.values()];
    if (rows.some((r) => r.url === source.url)) {
      return Promise.reject(new SourceExistsError());
    }
    const row: SyncSource = {
      id: randomUUID(),
      url: source.url,
      label: source.label,
      kind: sourceKindOf(source.url),
      enabled: true,
      sort: rows.length === 0 ? 0 : Math.max(...rows.map((r) => r.sort)) + 1,
      createdAt: this.clock.now().toISOString(),
      lastReadAt: null,
      lastStatus: null,
      lastError: null,
    };
    this.rows.set(row.id, row);
    return Promise.resolve(structuredClone(row));
  }

  update(id: string, patch: SyncSourcePatch): Promise<SyncSource | null> {
    const row = this.rows.get(id);
    if (!row) {
      return Promise.resolve(null);
    }
    const next: SyncSource = {
      ...row,
      ...(patch.label !== undefined ? { label: patch.label } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.sort !== undefined ? { sort: patch.sort } : {}),
    };
    this.rows.set(id, next);
    return Promise.resolve(structuredClone(next));
  }

  delete(id: string): Promise<boolean> {
    return Promise.resolve(this.rows.delete(id));
  }

  markRead(id: string, read: SourceRead): Promise<void> {
    const row = this.rows.get(id);
    if (row) {
      this.rows.set(id, { ...row, ...readFields(read) });
    }
    return Promise.resolve();
  }

  /** Test helper: the row for a URL. */
  byUrl(url: string): SyncSource | undefined {
    return [...this.rows.values()].find((r) => r.url === url);
  }
}

/** Like the table: unique (entity, url), oldest first. */
export class InMemoryEntitySourceRepository extends EntitySourceRepository {
  readonly rows: EntitySource[] = [];

  constructor(private readonly clock = new TickingClock()) {
    super();
  }

  listFor(ref: EntityRef): Promise<EntitySource[]> {
    return Promise.resolve(structuredClone(this.of(ref)));
  }

  count(ref: EntityRef): Promise<number> {
    return Promise.resolve(this.of(ref).length);
  }

  /** Check and insert in one synchronous step, so concurrent calls can't both pass (like the DB lock). */
  createWithinLimit(
    ref: EntityRef,
    source: NewSource,
    max: number,
  ): Promise<EntitySource | 'limit'> {
    if (this.of(ref).length >= max) {
      return Promise.resolve('limit');
    }
    return this.create(ref, source);
  }

  create(ref: EntityRef, source: NewSource): Promise<EntitySource> {
    if (this.of(ref).some((r) => r.url === source.url)) {
      return Promise.reject(new SourceExistsError());
    }
    const row: EntitySource = {
      id: randomUUID(),
      entityType: ref.entityType,
      entityId: ref.entityId,
      url: source.url,
      label: source.label,
      kind: sourceKindOf(source.url),
      createdAt: this.clock.now().toISOString(),
      lastReadAt: null,
      lastStatus: null,
      lastError: null,
    };
    this.rows.push(row);
    return Promise.resolve(structuredClone(row));
  }

  delete(ref: EntityRef, id: string): Promise<boolean> {
    const index = this.rows.findIndex(
      (r) =>
        r.id === id &&
        r.entityType === ref.entityType &&
        r.entityId === ref.entityId,
    );
    if (index === -1) {
      return Promise.resolve(false);
    }
    this.rows.splice(index, 1);
    return Promise.resolve(true);
  }

  deleteFor(ref: EntityRef): Promise<number> {
    const before = this.rows.length;
    const kept = this.rows.filter(
      (r) => !(r.entityType === ref.entityType && r.entityId === ref.entityId),
    );
    this.rows.splice(0, this.rows.length, ...kept);
    return Promise.resolve(before - kept.length);
  }

  markRead(id: string, read: SourceRead): Promise<void> {
    const row = this.rows.find((r) => r.id === id);
    if (row) {
      Object.assign(row, readFields(read));
    }
    return Promise.resolve();
  }

  private of(ref: EntityRef): EntitySource[] {
    return this.rows.filter(
      (r) => r.entityType === ref.entityType && r.entityId === ref.entityId,
    );
  }
}

/** Serves registered pages by URL; anything else fails like a blocked or unreachable page. */
export class FakeWebPageClient extends WebPageClient {
  readonly pages = new Map<string, WebPage>();
  readonly failures = new Map<string, WebPageError>();
  readonly requested: string[] = [];

  /** Registers an HTML page at `url`. */
  html(url: string, body: string): void {
    this.pages.set(url, {
      url,
      contentType: 'text/html; charset=utf-8',
      body,
    });
  }

  fetchPage(url: string): Promise<WebPage> {
    this.requested.push(url);
    const failure = this.failures.get(url);
    if (failure) {
      return Promise.reject(failure);
    }
    const page = this.pages.get(url);
    if (!page) {
      return Promise.reject(
        new WebPageError(`${new URL(url).hostname}: HTTP 404`, 'http'),
      );
    }
    return Promise.resolve({ ...page });
  }
}
