import { Injectable } from '@nestjs/common';
import { sourceKindOf, type SyncSource } from '@srb/contracts';
import { ListContentUseCase } from '../../content/application/list-content.use-case.js';
import type { NewSuggestion } from '../domain/suggestion.js';
import { RunStatsRecorder, safeRunError } from '../domain/sync-run.js';
import { completeRun } from './complete-run.js';
import {
  loadSnapshot,
  snapshotEntities,
  type ContentSnapshot,
} from './content-snapshot.js';
import type { ReadArticle } from './pipeline/article-reader.service.js';
import { EntityMatcher } from './pipeline/entity-matcher.service.js';
import { ExtractionMapper } from './pipeline/extraction-mapper.service.js';
import { LinkedRecordSteps } from './pipeline/linked-steps.service.js';
import {
  type SectionExtraction,
  SectionExtractor,
} from './pipeline/section-extractor.service.js';
import { SourceReader } from './pipeline/source-reader.service.js';
import { ArticleExtractor } from './ports/article-extractor.port.js';
import {
  SuggestionRepository,
  SyncLog,
  SyncRunRepository,
  SyncSourceRepository,
  type WikiLinkRecord,
  WikiLinkRepository,
} from './ports/repositories.port.js';
import { PublicAtlas } from './ports/public-atlas.port.js';
import {
  CommonsClient,
  WikidataClient,
  WikipediaClient,
} from './ports/wikimedia.ports.js';
import { RunLookups } from './run-lookups.js';
import { saveSuggestions } from './save-suggestions.js';

type RunContext = {
  readonly runId: string;
  readonly recorder: RunStatsRecorder;
  readonly lookups: RunLookups;
};

/** A source that was read in this run. */
type ReadSource = {
  readonly source: SyncSource;
  readonly article: ReadArticle;
};

export const NO_ENABLED_SOURCES = 'no enabled sync sources';

/** The matcher's candidates: the union of the links of every Wikipedia source (web pages have none). */
function wikipediaLinks(read: readonly ReadSource[]): string[] {
  return [
    ...new Set(
      read
        .filter((r) => sourceKindOf(r.source.url) === 'wikipedia')
        .flatMap((r) => r.article.links),
    ),
  ];
}

/**
 * One sync run, start to finish (docs/wiki-sync.md, "Pipeline"). Never throws: the outcome is
 * recorded on the run row as succeeded, partial (with warnings) or failed.
 */
@Injectable()
export class RunSyncUseCase {
  constructor(
    private readonly listContent: ListContentUseCase,
    private readonly wikipedia: WikipediaClient,
    private readonly wikidata: WikidataClient,
    private readonly commons: CommonsClient,
    private readonly extractor: ArticleExtractor,
    private readonly runs: SyncRunRepository,
    private readonly suggestions: SuggestionRepository,
    private readonly links: WikiLinkRepository,
    private readonly publicAtlas: PublicAtlas,
    private readonly sources: SyncSourceRepository,
    private readonly reader: SourceReader,
    private readonly matcher: EntityMatcher,
    private readonly steps: LinkedRecordSteps,
    private readonly sectionExtractor: SectionExtractor,
    private readonly mapper: ExtractionMapper,
    private readonly log: SyncLog,
  ) {}

  async execute(runId: string): Promise<void> {
    const recorder = new RunStatsRecorder();
    const context: RunContext = {
      runId,
      recorder,
      lookups: new RunLookups(
        this.wikipedia,
        this.wikidata,
        this.commons,
        recorder,
      ),
    };
    await completeRun(
      { runs: this.runs, publicAtlas: this.publicAtlas, log: this.log },
      runId,
      recorder,
      () => this.pipeline(context),
    );
  }

  private async pipeline(context: RunContext): Promise<void> {
    const read = await this.readSources(context);
    context.recorder.add(
      'sectionsRead',
      read.reduce((sum, r) => sum + r.article.sections.length, 0),
    );
    const snapshot = await loadSnapshot(this.listContent);

    const links = await this.matchStep(context, snapshot, wikipediaLinks(read));
    await this.progress(context);

    const linked = await this.steps.resolve(snapshot, links, context.lookups);
    const facts = await this.steps.facts(linked, context.lookups);
    await this.save(
      context,
      this.steps.wikidataSuggestions(snapshot, linked, facts),
    );
    await this.steps.markSynced(linked, facts);
    await this.progress(context);

    context.recorder.add(
      'imagesAttached',
      await this.steps.attachImages(linked, facts, context.lookups),
    );
    await this.progress(context);

    if (this.extractor.enabled) {
      const extractions: SectionExtraction[] = [];
      for (const { article } of read) {
        extractions.push(
          ...(await this.sectionExtractor.extractAll(
            article,
            context.recorder,
          )),
        );
      }
      await this.progress(context);
      const all = await this.links.listAll();
      await this.save(
        context,
        await this.mapper.map(extractions, snapshot, all, context.lookups),
      );
    }
  }

  /**
   * Step 1: every enabled source in `sort` order, one at a time. A source that fails is recorded on
   * its row and as a run warning (partial); the run fails only when none is enabled or all fail.
   */
  private async readSources(context: RunContext): Promise<ReadSource[]> {
    const sources = await this.sources.listEnabled();
    if (sources.length === 0) {
      throw new Error(NO_ENABLED_SOURCES);
    }
    const read: ReadSource[] = [];
    const failures: string[] = [];
    for (const source of sources) {
      let article: ReadArticle | null = null;
      let failure: string | null = null;
      try {
        article = await this.reader.read(source.url);
      } catch (error) {
        failure = safeRunError(error);
      }
      await this.sources.markRead(source.id, {
        status: article ? 'ok' : 'error',
        error: failure,
        at: new Date(),
      });
      if (article) {
        read.push({ source, article });
        continue;
      }
      failures.push(`${source.url}: ${failure ?? 'unknown error'}`);
      context.recorder.warn(`source ${source.url} failed: ${failure ?? ''}`);
    }
    if (read.length === 0) {
      throw new Error(`every sync source failed (${failures.join('; ')})`);
    }
    return read;
  }

  /** Step 2: auto-applies exact links and queues the rest. Returns every link after the step. */
  private async matchStep(
    context: RunContext,
    snapshot: ContentSnapshot,
    articleLinks: readonly string[],
  ): Promise<WikiLinkRecord[]> {
    const existing = await this.links.listAll();
    const entities = snapshotEntities(snapshot);
    const result = await this.matcher.match(
      entities,
      existing,
      articleLinks,
      context.lookups,
    );
    for (const link of result.links) {
      await this.links.save(link);
    }
    context.recorder.add('linksCreated', result.links.length);
    context.recorder.add('entitiesMatched', result.matched);
    await this.save(context, result.suggestions);
    return [...existing, ...result.links];
  }

  private async save(
    context: RunContext,
    suggestions: readonly NewSuggestion[],
  ): Promise<void> {
    const created = await saveSuggestions(
      this.suggestions,
      context.runId,
      suggestions,
    );
    context.recorder.add('suggestionsCreated', created);
  }

  private async progress(context: RunContext): Promise<void> {
    await this.runs.saveStats(context.runId, context.recorder.snapshot());
  }
}
