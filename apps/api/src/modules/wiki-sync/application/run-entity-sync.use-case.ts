import { Injectable } from '@nestjs/common';
import type { SyncRunScope } from '@srb/contracts';
import { ListContentUseCase } from '../../content/application/list-content.use-case.js';
import { LEAD_HEADING } from '../domain/article.js';
import type { FieldTarget } from '../domain/content-fields.js';
import {
  hasProfileTargets,
  type ProfileSourceText,
} from '../domain/extraction.js';
import { budgetSourceTexts } from '../domain/source-budget.js';
import type { NewSuggestion } from '../domain/suggestion.js';
import { refKey, wikipediaUrl } from '../domain/sync-entity.js';
import { RunStatsRecorder, safeRunError } from '../domain/sync-run.js';
import { completeRun } from './complete-run.js';
import {
  type ContentSnapshot,
  indexByRef,
  loadSnapshot,
  type SnapshotEntity,
  snapshotEntities,
  snapshotTarget,
} from './content-snapshot.js';
import {
  ArticleReader,
  type ReadArticle,
} from './pipeline/article-reader.service.js';
import { EntityMatcher } from './pipeline/entity-matcher.service.js';
import { LinkedRecordSteps } from './pipeline/linked-steps.service.js';
import { mapProfile, profileCurrent } from './pipeline/profile-mapper.js';
import { ProfileExtractor } from './pipeline/profile-extractor.service.js';
import { SourceReader } from './pipeline/source-reader.service.js';
import { ArticleExtractor } from './ports/article-extractor.port.js';
import {
  EntitySourceRepository,
  SuggestionRepository,
  SyncLog,
  SyncRunRepository,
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

export const RECORD_GONE = 'record no longer exists';

type RunContext = {
  readonly runId: string;
  readonly scope: SyncRunScope;
  readonly recorder: RunStatsRecorder;
  readonly lookups: RunLookups;
};

/** One source as the prompt sees it: the lead as is, every other section under a `## heading`. */
export function articleText(article: ReadArticle): string {
  return article.sections
    .map((section) =>
      section.heading === LEAD_HEADING
        ? section.text
        : `## ${section.heading}\n${section.text}`,
    )
    .join('\n\n');
}

/**
 * A per-record run (spec §3, docs/wiki-sync.md): link match, Wikidata diff and images for one record,
 * then Claude over its Wikipedia article and extra sources. Same contract as RunSyncUseCase: never
 * throws; the run row ends succeeded, partial (with warnings) or failed.
 */
@Injectable()
export class RunEntitySyncUseCase {
  constructor(
    private readonly listContent: ListContentUseCase,
    private readonly wikipedia: WikipediaClient,
    private readonly wikidata: WikidataClient,
    private readonly commons: CommonsClient,
    private readonly extractor: ArticleExtractor,
    private readonly runs: SyncRunRepository,
    private readonly suggestions: SuggestionRepository,
    private readonly links: WikiLinkRepository,
    private readonly entitySources: EntitySourceRepository,
    private readonly publicAtlas: PublicAtlas,
    private readonly articles: ArticleReader,
    private readonly reader: SourceReader,
    private readonly matcher: EntityMatcher,
    private readonly steps: LinkedRecordSteps,
    private readonly profiles: ProfileExtractor,
    private readonly log: SyncLog,
  ) {}

  async execute(runId: string, scope: SyncRunScope): Promise<void> {
    const recorder = new RunStatsRecorder();
    const context: RunContext = {
      runId,
      scope,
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
    const snapshot = await loadSnapshot(this.listContent);
    const entity = indexByRef(snapshotEntities(snapshot)).get(
      refKey(context.scope),
    );
    const target = snapshotTarget(snapshot, context.scope);
    if (!entity || !target) {
      throw new Error(RECORD_GONE);
    }

    const link = await this.linkStep(context, entity);
    await this.progress(context);

    if (link) {
      await this.linkedStep(context, snapshot, link);
    }

    await this.textStep(context, snapshot, entity, target, link);
  }

  /** Step 1: the record's link, matching it first (candidates from its own name) when it has none. */
  private async linkStep(
    context: RunContext,
    entity: SnapshotEntity,
  ): Promise<WikiLinkRecord | null> {
    const own = await this.links.find(entity.ref);
    if (own) {
      return own;
    }
    const existing = await this.links.listAll();
    const result = await this.matcher.match(
      [entity],
      existing,
      [],
      context.lookups,
    );
    for (const link of result.links) {
      await this.links.save(link);
    }
    context.recorder.add('linksCreated', result.links.length);
    context.recorder.add('entitiesMatched', result.matched);
    await this.save(context, result.suggestions);
    return result.links[0] ?? null;
  }

  /** Steps 2 and 3, the same code the full run uses, for this one link. */
  private async linkedStep(
    context: RunContext,
    snapshot: ContentSnapshot,
    link: WikiLinkRecord,
  ): Promise<void> {
    const linked = await this.steps.resolve(snapshot, [link], context.lookups);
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
  }

  /** Step 4: the record's sources through extract-profile, as field / item / event suggestions. */
  private async textStep(
    context: RunContext,
    snapshot: ContentSnapshot,
    entity: SnapshotEntity,
    target: FieldTarget,
    link: WikiLinkRecord | null,
  ): Promise<void> {
    if (!this.extractor.enabled || !hasProfileTargets(target.entityType)) {
      return;
    }
    const sources = budgetSourceTexts(await this.readSources(context, link));
    await this.progress(context);
    if (sources.length === 0) {
      return;
    }
    const profile = await this.profiles.extract(
      {
        entityType: target.entityType,
        name: entity.subject.name,
        current: profileCurrent(target),
        sources,
      },
      context.recorder,
    );
    if (!profile) {
      return;
    }
    const { suggestions, skipped } = mapProfile(
      target,
      profile,
      snapshot.people,
    );
    for (const line of skipped) {
      this.log.info(
        `profile proposal skipped for ${refKey(context.scope)}: ${line}`,
      );
    }
    await this.save(context, suggestions);
  }

  /**
   * The linked Wikipedia article first, then the record's extra sources oldest first. A source that
   * fails is a run warning (partial); extra sources also record the outcome on their row. A URL
   * already read earlier in the list is not sent twice.
   */
  private async readSources(
    context: RunContext,
    link: WikiLinkRecord | null,
  ): Promise<ProfileSourceText[]> {
    const texts: ProfileSourceText[] = [];
    const add = (url: string, article: ReadArticle): void => {
      context.recorder.add('sectionsRead', article.sections.length);
      if (!texts.some((t) => t.url === url)) {
        texts.push({ url, text: articleText(article) });
      }
    };

    if (link) {
      try {
        const article = await this.articles.read(link.wikipediaTitle);
        add(article.url, article);
      } catch (error) {
        context.recorder.warn(
          `source ${wikipediaUrl(link.wikipediaTitle)} failed: ${safeRunError(error)}`,
        );
      }
    }

    for (const source of await this.entitySources.listFor(context.scope)) {
      let article: ReadArticle | null = null;
      let failure: string | null = null;
      try {
        article = await this.reader.read(source.url);
      } catch (error) {
        failure = safeRunError(error);
      }
      await this.entitySources.markRead(source.id, {
        status: article ? 'ok' : 'error',
        error: failure,
        at: new Date(),
      });
      if (article) {
        add(source.url, article);
        continue;
      }
      context.recorder.warn(`source ${source.url} failed: ${failure ?? ''}`);
    }
    return texts;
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
