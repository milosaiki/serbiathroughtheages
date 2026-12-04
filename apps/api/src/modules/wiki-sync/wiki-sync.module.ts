import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AppConfig } from '../../shared/config/app-config.js';
import { AuthModule } from '../auth/auth.module.js';
import { ContentModule } from '../content/content.module.js';
import { AcceptSuggestionUseCase } from './application/accept-suggestion.use-case.js';
import { CleanUpDeletedEntityUseCase } from './application/clean-up-deleted-entity.use-case.js';
import { GetRunUseCase } from './application/get-run.use-case.js';
import { GetSuggestionUseCase } from './application/get-suggestion.use-case.js';
import { ListRunsUseCase } from './application/list-runs.use-case.js';
import { ListSuggestionsUseCase } from './application/list-suggestions.use-case.js';
import {
  ListMediaUseCase,
  UpdateMediaUseCase,
} from './application/media.use-cases.js';
import { ArticleReader } from './application/pipeline/article-reader.service.js';
import { EntityMatcher } from './application/pipeline/entity-matcher.service.js';
import { ExtractionMapper } from './application/pipeline/extraction-mapper.service.js';
import { ImageCollector } from './application/pipeline/image-collector.service.js';
import { LinkedRecordSteps } from './application/pipeline/linked-steps.service.js';
import { ProfileExtractor } from './application/pipeline/profile-extractor.service.js';
import { SectionExtractor } from './application/pipeline/section-extractor.service.js';
import { SourceReader } from './application/pipeline/source-reader.service.js';
import { WebPageReader } from './application/pipeline/web-page-reader.service.js';
import { WikidataDiffer } from './application/pipeline/wikidata-differ.service.js';
import {
  ArticleExtractor,
  ExtractionCache,
} from './application/ports/article-extractor.port.js';
import {
  EntitySourceRepository,
  EntityWriteLock,
  MediaRepository,
  SuggestionRepository,
  SyncLock,
  SyncLog,
  SyncRunRepository,
  SyncSourceRepository,
  WikiLinkRepository,
} from './application/ports/repositories.port.js';
import { PublicAtlas } from './application/ports/public-atlas.port.js';
import { WebPageClient } from './application/ports/web-page.port.js';
import {
  CommonsClient,
  WikidataClient,
  WikipediaClient,
} from './application/ports/wikimedia.ports.js';
import { RecoverStaleRunsUseCase } from './application/recover-stale-runs.use-case.js';
import { RejectSuggestionUseCase } from './application/reject-suggestion.use-case.js';
import { RunEntitySyncUseCase } from './application/run-entity-sync.use-case.js';
import { RunSyncUseCase } from './application/run-sync.use-case.js';
import {
  CreateEntitySourceUseCase,
  CreateSyncSourceUseCase,
  DeleteEntitySourceUseCase,
  DeleteSyncSourceUseCase,
  ListEntitySourcesUseCase,
  ListSyncSourcesUseCase,
  UpdateSyncSourceUseCase,
} from './application/sources.use-cases.js';
import { TriggerSyncUseCase } from './application/trigger-sync.use-case.js';
import {
  DeleteWikiLinkUseCase,
  GetWikiLinkUseCase,
  SetWikiLinkUseCase,
} from './application/wiki-link.use-cases.js';
import {
  AnthropicArticleExtractor,
  DisabledArticleExtractor,
} from './infrastructure/anthropic/anthropic-article.extractor.js';
import {
  DEFAULT_HTTP_OPTIONS,
  PoliteHttpClient,
} from './infrastructure/http/polite-http.client.js';
import { AtlasRefreshPublicAtlas } from './infrastructure/atlas-refresh.public-atlas.js';
import { NestSyncLog } from './infrastructure/nest-sync.log.js';
import { PgAdvisoryEntityWriteLock } from './infrastructure/persistence/pg-advisory.entity-write-lock.js';
import { PgAdvisorySyncLock } from './infrastructure/persistence/pg-advisory.sync-lock.js';
import {
  PrismaEntitySourceRepository,
  PrismaExtractionCache,
  PrismaMediaRepository,
  PrismaSuggestionRepository,
  PrismaSyncRunRepository,
  PrismaSyncSourceRepository,
  PrismaWikiLinkRepository,
} from './infrastructure/persistence/prisma-wiki-sync.repositories.js';
import { CommonsApiClient } from './infrastructure/wikimedia/commons.client.js';
import { MediaWikiWikipediaClient } from './infrastructure/wikimedia/mediawiki-wikipedia.client.js';
import { GuardedWebPageClient } from './infrastructure/web/guarded-web-page.client.js';
import { WikidataApiClient } from './infrastructure/wikimedia/wikidata.client.js';
import { WikiSyncDeletionHook } from './infrastructure/wiki-sync-deletion.hook.js';
import { WikiSyncScheduler } from './infrastructure/wiki-sync.scheduler.js';
import { EntitySourcesController } from './presentation/entity-sources.controller.js';
import { MediaController } from './presentation/media.controller.js';
import { SuggestionsController } from './presentation/suggestions.controller.js';
import { SyncRunsController } from './presentation/sync-runs.controller.js';
import { SyncSourcesController } from './presentation/sync-sources.controller.js';
import { WikiLinksController } from './presentation/wiki-links.controller.js';

function articleExtractor(config: AppConfig): ArticleExtractor {
  const { llm } = config;
  if (llm.apiKey === null) {
    return new DisabledArticleExtractor(llm.model);
  }
  return new AnthropicArticleExtractor({ ...llm, apiKey: llm.apiKey });
}

/** Wikipedia sync (docs/wiki-sync.md): background job, review queue, sources, wiki links and images. */
@Module({
  imports: [ScheduleModule.forRoot(), ContentModule, AuthModule],
  controllers: [
    SyncRunsController,
    SuggestionsController,
    WikiLinksController,
    MediaController,
    SyncSourcesController,
    EntitySourcesController,
  ],
  providers: [
    // use cases
    TriggerSyncUseCase,
    RunSyncUseCase,
    RunEntitySyncUseCase,
    RecoverStaleRunsUseCase,
    ListRunsUseCase,
    GetRunUseCase,
    ListSuggestionsUseCase,
    GetSuggestionUseCase,
    AcceptSuggestionUseCase,
    RejectSuggestionUseCase,
    GetWikiLinkUseCase,
    SetWikiLinkUseCase,
    DeleteWikiLinkUseCase,
    ListMediaUseCase,
    UpdateMediaUseCase,
    CleanUpDeletedEntityUseCase,
    ListSyncSourcesUseCase,
    CreateSyncSourceUseCase,
    UpdateSyncSourceUseCase,
    DeleteSyncSourceUseCase,
    ListEntitySourcesUseCase,
    CreateEntitySourceUseCase,
    DeleteEntitySourceUseCase,
    // pipeline steps
    ArticleReader,
    WebPageReader,
    SourceReader,
    EntityMatcher,
    WikidataDiffer,
    ImageCollector,
    LinkedRecordSteps,
    SectionExtractor,
    ProfileExtractor,
    ExtractionMapper,
    // ports → adapters
    {
      provide: PoliteHttpClient,
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        new PoliteHttpClient({
          ...DEFAULT_HTTP_OPTIONS,
          userAgent: config.wikiSync.userAgent,
        }),
    },
    { provide: WikipediaClient, useClass: MediaWikiWikipediaClient },
    { provide: WikidataClient, useClass: WikidataApiClient },
    { provide: CommonsClient, useClass: CommonsApiClient },
    { provide: WebPageClient, useClass: GuardedWebPageClient },
    {
      provide: ArticleExtractor,
      inject: [AppConfig],
      useFactory: articleExtractor,
    },
    { provide: ExtractionCache, useClass: PrismaExtractionCache },
    { provide: SyncRunRepository, useClass: PrismaSyncRunRepository },
    { provide: SuggestionRepository, useClass: PrismaSuggestionRepository },
    { provide: WikiLinkRepository, useClass: PrismaWikiLinkRepository },
    { provide: MediaRepository, useClass: PrismaMediaRepository },
    { provide: SyncSourceRepository, useClass: PrismaSyncSourceRepository },
    { provide: EntitySourceRepository, useClass: PrismaEntitySourceRepository },
    { provide: PublicAtlas, useClass: AtlasRefreshPublicAtlas },
    { provide: SyncLock, useClass: PgAdvisorySyncLock },
    { provide: EntityWriteLock, useClass: PgAdvisoryEntityWriteLock },
    { provide: SyncLog, useFactory: (): SyncLog => new NestSyncLog() },
    // delivery
    WikiSyncScheduler,
    WikiSyncDeletionHook,
  ],
})
export class WikiSyncModule {}
