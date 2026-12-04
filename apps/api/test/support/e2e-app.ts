// The real Nest app (guards, pipes, filter, prefix, helmet) with in-memory adapters bound in place of
// Postgres, Wikimedia and Claude. Shared by the e2e specs. No database or network is touched.
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AtlasReader } from '../../src/modules/atlas/application/atlas-reader.port.js';
import {
  AdminUserRepository,
  PasswordHasher,
} from '../../src/modules/auth/domain/auth.ports.js';
import { ScryptPasswordHasher } from '../../src/modules/auth/infrastructure/scrypt-password.hasher.js';
import { ContentRepository } from '../../src/modules/content/domain/content.repository.js';
import { DatabaseProbe } from '../../src/modules/health/domain/database.probe.js';
import {
  ArticleExtractor,
  ExtractionCache,
} from '../../src/modules/wiki-sync/application/ports/article-extractor.port.js';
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
} from '../../src/modules/wiki-sync/application/ports/repositories.port.js';
import { WebPageClient } from '../../src/modules/wiki-sync/application/ports/web-page.port.js';
import {
  CommonsClient,
  WikidataClient,
  WikipediaClient,
} from '../../src/modules/wiki-sync/application/ports/wikimedia.ports.js';
import { PrismaService } from '../../src/shared/prisma/prisma.service.js';
import {
  FakeDatabaseProbe,
  InMemoryAdminUserRepository,
  InMemoryContentRepository,
  RepositoryAtlasReader,
} from './fakes.js';
import { sampleAtlas } from './fixtures.js';
import { wikiWorld } from './wiki-sync-fixtures.js';
import {
  FakeArticleExtractor,
  FakeSyncLock,
  FakeWebPageClient,
  HISTORY_OF_SERBIA_URL,
  InMemoryEntitySourceRepository,
  InMemoryEntityWriteLock,
  InMemoryExtractionCache,
  InMemoryMediaRepository,
  InMemorySuggestionRepository,
  InMemorySyncRunRepository,
  InMemorySyncSourceRepository,
  InMemoryWikiLinkRepository,
  SilentSyncLog,
} from './wiki-sync-fakes.js';

export const ADMIN = {
  id: '3f1e0b6c-8d2a-4c5b-9e7f-1a2b3c4d5e6f',
  email: 'admin@example.com',
  password: 'e2e-password-123',
};

// Real environment variables win over apps/api/.env, so the suites do not depend on a local .env.
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://unused:unused@localhost:1/unused',
  JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-0123456789',
  JWT_TTL_SECONDS: '3600',
  WEB_REVALIDATE_URL: '',
  REVALIDATE_SECRET: '',
  CORS_ORIGINS: '',
  WIKI_SYNC_ENABLED: 'false',
  WIKI_USER_AGENT: 'SrbijaKrozVekove-e2e/0.1 (https://example.org)',
  ANTHROPIC_API_KEY: '',
});

export function wikiSyncFakes() {
  return {
    ...wikiWorld(),
    runs: new InMemorySyncRunRepository(),
    suggestions: new InMemorySuggestionRepository(),
    links: new InMemoryWikiLinkRepository(),
    media: new InMemoryMediaRepository(),
    sources: new InMemorySyncSourceRepository([
      { url: HISTORY_OF_SERBIA_URL, label: 'History of Serbia' },
    ]),
    entitySources: new InMemoryEntitySourceRepository(),
    webPages: new FakeWebPageClient(),
    cache: new InMemoryExtractionCache(),
    lock: new FakeSyncLock(),
    entityLocks: new InMemoryEntityWriteLock(),
    extractor: new FakeArticleExtractor(false),
    log: new SilentSyncLog(),
  };
}

export type WikiSyncFakes = ReturnType<typeof wikiSyncFakes>;

export async function createApp(): Promise<{
  app: INestApplication<App>;
  reader: RepositoryAtlasReader;
  content: InMemoryContentRepository;
  wiki: WikiSyncFakes;
}> {
  // Imported after the env is set: ConfigModule.forRoot validates at import time.
  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/app.setup.js');

  const hasher = new ScryptPasswordHasher({
    logN: 10,
    r: 8,
    p: 1,
    keyLength: 64,
    saltLength: 16,
  });
  const passwordHash = await hasher.hash(ADMIN.password);
  const content = new InMemoryContentRepository(sampleAtlas());
  const wiki = wikiSyncFakes();
  // The atlas includes the sync's visible images, so it reads the same media fake.
  const reader = new RepositoryAtlasReader(content, wiki.media);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({ $disconnect: () => Promise.resolve() })
    .overrideProvider(ContentRepository)
    .useValue(content)
    .overrideProvider(AtlasReader)
    .useValue(reader)
    .overrideProvider(AdminUserRepository)
    .useValue(
      new InMemoryAdminUserRepository([
        { id: ADMIN.id, email: ADMIN.email, passwordHash },
      ]),
    )
    .overrideProvider(PasswordHasher)
    .useValue(hasher)
    .overrideProvider(DatabaseProbe)
    .useValue(new FakeDatabaseProbe())
    .overrideProvider(WikipediaClient)
    .useValue(wiki.wikipedia)
    .overrideProvider(WikidataClient)
    .useValue(wiki.wikidata)
    .overrideProvider(CommonsClient)
    .useValue(wiki.commons)
    .overrideProvider(ArticleExtractor)
    .useValue(wiki.extractor)
    .overrideProvider(ExtractionCache)
    .useValue(wiki.cache)
    .overrideProvider(SyncRunRepository)
    .useValue(wiki.runs)
    .overrideProvider(SuggestionRepository)
    .useValue(wiki.suggestions)
    .overrideProvider(WikiLinkRepository)
    .useValue(wiki.links)
    .overrideProvider(MediaRepository)
    .useValue(wiki.media)
    .overrideProvider(SyncSourceRepository)
    .useValue(wiki.sources)
    .overrideProvider(EntitySourceRepository)
    .useValue(wiki.entitySources)
    .overrideProvider(WebPageClient)
    .useValue(wiki.webPages)
    .overrideProvider(SyncLock)
    .useValue(wiki.lock)
    .overrideProvider(EntityWriteLock)
    .useValue(wiki.entityLocks)
    .overrideProvider(SyncLog)
    .useValue(wiki.log)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app);
  await app.init();
  return { app, reader, content, wiki };
}

export function login(app: INestApplication<App>, password = ADMIN.password) {
  return request(app.getHttpServer())
    .post('/v1/auth/login')
    .send({ email: ADMIN.email, password });
}
