import { Module } from '@nestjs/common';
import { AtlasModule } from '../atlas/atlas.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ContentDeletionHooks } from './application/content-deletion-hooks.js';
import { CreateContentUseCase } from './application/create-content.use-case.js';
import { DeleteContentUseCase } from './application/delete-content.use-case.js';
import { GetContentUseCase } from './application/get-content.use-case.js';
import { ListContentUseCase } from './application/list-content.use-case.js';
import { ReferenceIntegrity } from './application/reference-integrity.js';
import { UpdateContentUseCase } from './application/update-content.use-case.js';
import { ContentChangedNotifier } from './domain/content-changed.notifier.js';
import { ContentDeletionHook } from './domain/content-deletion.hook.js';
import { ContentRepository } from './domain/content.repository.js';
import { AtlasRefreshNotifier } from './infrastructure/atlas-refresh.notifier.js';
import { PrismaContentRepository } from './infrastructure/prisma-content.repository.js';
import { WebRevalidationClient } from './infrastructure/web-revalidation.client.js';
import { createContentController } from './presentation/content-controller.factory.js';
import { CONTENT_ROUTES } from './presentation/content-routes.js';

@Module({
  imports: [AtlasModule, AuthModule],
  controllers: CONTENT_ROUTES.map((route) => createContentController(route)),
  providers: [
    ListContentUseCase,
    GetContentUseCase,
    CreateContentUseCase,
    UpdateContentUseCase,
    DeleteContentUseCase,
    ReferenceIntegrity,
    WebRevalidationClient,
    { provide: ContentRepository, useClass: PrismaContentRepository },
    AtlasRefreshNotifier,
    { provide: ContentChangedNotifier, useExisting: AtlasRefreshNotifier },
    ContentDeletionHooks,
    { provide: ContentDeletionHook, useExisting: ContentDeletionHooks },
  ],
  // For features built on content (wiki-sync): its use cases, the deletion hook registry, and the
  // atlas refresher (bound behind wiki-sync's own PublicAtlas port, never used by its application code).
  exports: [
    ListContentUseCase,
    GetContentUseCase,
    CreateContentUseCase,
    UpdateContentUseCase,
    ContentDeletionHooks,
    AtlasRefreshNotifier,
  ],
})
export class ContentModule {}
