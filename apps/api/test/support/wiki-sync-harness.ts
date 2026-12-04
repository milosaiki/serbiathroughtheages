// Wires the real wiki-sync use cases (and the real content use cases) over in-memory fakes.
import { CreateContentUseCase } from '../../src/modules/content/application/create-content.use-case.js';
import { GetContentUseCase } from '../../src/modules/content/application/get-content.use-case.js';
import { ListContentUseCase } from '../../src/modules/content/application/list-content.use-case.js';
import { ReferenceIntegrity } from '../../src/modules/content/application/reference-integrity.js';
import { UpdateContentUseCase } from '../../src/modules/content/application/update-content.use-case.js';
import { AcceptSuggestionUseCase } from '../../src/modules/wiki-sync/application/accept-suggestion.use-case.js';
import { ArticleReader } from '../../src/modules/wiki-sync/application/pipeline/article-reader.service.js';
import { EntityMatcher } from '../../src/modules/wiki-sync/application/pipeline/entity-matcher.service.js';
import { ExtractionMapper } from '../../src/modules/wiki-sync/application/pipeline/extraction-mapper.service.js';
import { ImageCollector } from '../../src/modules/wiki-sync/application/pipeline/image-collector.service.js';
import { LinkedRecordSteps } from '../../src/modules/wiki-sync/application/pipeline/linked-steps.service.js';
import { ProfileExtractor } from '../../src/modules/wiki-sync/application/pipeline/profile-extractor.service.js';
import { SectionExtractor } from '../../src/modules/wiki-sync/application/pipeline/section-extractor.service.js';
import { SourceReader } from '../../src/modules/wiki-sync/application/pipeline/source-reader.service.js';
import { WebPageReader } from '../../src/modules/wiki-sync/application/pipeline/web-page-reader.service.js';
import { WikidataDiffer } from '../../src/modules/wiki-sync/application/pipeline/wikidata-differ.service.js';
import type { NewSource } from '../../src/modules/wiki-sync/application/ports/repositories.port.js';
import { RejectSuggestionUseCase } from '../../src/modules/wiki-sync/application/reject-suggestion.use-case.js';
import { RunEntitySyncUseCase } from '../../src/modules/wiki-sync/application/run-entity-sync.use-case.js';
import { RunSyncUseCase } from '../../src/modules/wiki-sync/application/run-sync.use-case.js';
import { TriggerSyncUseCase } from '../../src/modules/wiki-sync/application/trigger-sync.use-case.js';
import type { SyncRunScope } from '@srb/contracts';
import { InMemoryContentRepository, RecordingNotifier } from './fakes.js';
import { sampleAtlas } from './fixtures.js';
import { testConfig, wikiWorld } from './wiki-sync-fixtures.js';
import {
  FakeArticleExtractor,
  FakeSyncLock,
  FakeWebPageClient,
  HISTORY_OF_SERBIA_URL,
  InMemoryEntityWriteLock,
  InMemoryEntitySourceRepository,
  InMemoryExtractionCache,
  InMemoryMediaRepository,
  InMemorySuggestionRepository,
  InMemorySyncRunRepository,
  InMemorySyncSourceRepository,
  InMemoryWikiLinkRepository,
  RecordingPublicAtlas,
  SilentSyncLog,
} from './wiki-sync-fakes.js';

/** What the migration seeds. */
export const DEFAULT_SOURCES: readonly NewSource[] = [
  { url: HISTORY_OF_SERBIA_URL, label: 'History of Serbia' },
];

export function syncHarness(
  options: { llm?: boolean; sources?: readonly NewSource[] } = {},
) {
  const config = testConfig();
  const content = new InMemoryContentRepository(sampleAtlas());
  const notifier = new RecordingNotifier();
  const integrity = new ReferenceIntegrity(content);
  const listContent = new ListContentUseCase(content);
  const getContent = new GetContentUseCase(content);
  const updateContent = new UpdateContentUseCase(content, integrity, notifier);
  const createContent = new CreateContentUseCase(content, integrity, notifier);

  const world = wikiWorld();
  const extractor = new FakeArticleExtractor(options.llm ?? false);
  const cache = new InMemoryExtractionCache();
  const runs = new InMemorySyncRunRepository();
  const suggestions = new InMemorySuggestionRepository();
  const links = new InMemoryWikiLinkRepository();
  const media = new InMemoryMediaRepository();
  const publicAtlas = new RecordingPublicAtlas();
  const lock = new FakeSyncLock();
  const entityLocks = new InMemoryEntityWriteLock();
  const log = new SilentSyncLog();
  const sources = new InMemorySyncSourceRepository(
    options.sources ?? DEFAULT_SOURCES,
  );
  const webPages = new FakeWebPageClient();
  const entitySources = new InMemoryEntitySourceRepository();

  const articles = new ArticleReader(world.wikipedia);
  const reader = new SourceReader(articles, new WebPageReader(webPages));
  const matcher = new EntityMatcher();
  const steps = new LinkedRecordSteps(
    new WikidataDiffer(),
    new ImageCollector(),
    links,
    media,
  );
  const runSync = new RunSyncUseCase(
    listContent,
    world.wikipedia,
    world.wikidata,
    world.commons,
    extractor,
    runs,
    suggestions,
    links,
    publicAtlas,
    sources,
    reader,
    matcher,
    steps,
    new SectionExtractor(extractor, cache, world.wikipedia, log),
    new ExtractionMapper(world.wikipedia, log),
    log,
  );
  const runEntitySync = new RunEntitySyncUseCase(
    listContent,
    world.wikipedia,
    world.wikidata,
    world.commons,
    extractor,
    runs,
    suggestions,
    links,
    entitySources,
    publicAtlas,
    articles,
    reader,
    matcher,
    steps,
    new ProfileExtractor(extractor, cache, log),
    log,
  );
  const trigger = new TriggerSyncUseCase(
    config,
    lock,
    runs,
    runSync,
    runEntitySync,
    getContent,
    extractor,
    log,
  );

  /** One complete run, awaited. */
  async function run() {
    const started = await runs.create({
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      llmEnabled: extractor.enabled,
      scope: null,
    });
    await runSync.execute(started.id);
    return finished(started.id);
  }

  /** One complete per-record run, awaited. */
  async function runEntity(scope: SyncRunScope) {
    const started = await runs.create({
      trigger: 'manual',
      triggeredBy: 'admin@example.com',
      llmEnabled: extractor.enabled,
      scope,
    });
    await runEntitySync.execute(started.id, scope);
    return finished(started.id);
  }

  async function finished(id: string) {
    const run = await runs.findById(id);
    if (!run) {
      throw new Error('run vanished');
    }
    return run;
  }

  return {
    config,
    content,
    notifier,
    ...world,
    extractor,
    cache,
    runs,
    suggestions,
    links,
    media,
    publicAtlas,
    lock,
    entityLocks,
    log,
    sources,
    entitySources,
    webPages,
    runSync,
    runEntitySync,
    getContent,
    trigger,
    run,
    runEntity,
    accept: new AcceptSuggestionUseCase(
      suggestions,
      links,
      entityLocks,
      getContent,
      updateContent,
      createContent,
    ),
    reject: new RejectSuggestionUseCase(suggestions),
  };
}
