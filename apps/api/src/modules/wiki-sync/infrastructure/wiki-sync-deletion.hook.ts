import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ContentDeletionHooks } from '../../content/application/content-deletion-hooks.js';
import { ContentDeletionHook } from '../../content/domain/content-deletion.hook.js';
import type { Resource } from '../../content/domain/content.types.js';
import { CleanUpDeletedEntityUseCase } from '../application/clean-up-deleted-entity.use-case.js';
import { SyncLog } from '../application/ports/repositories.port.js';

/**
 * ADAPTER: registers with the content module's deletion hooks, so deleting an entity also deletes its
 * wiki link, media, extra sources and pending suggestions. The entity is already gone when this runs, so a failure
 * here is logged rather than failing the admin's DELETE.
 */
@Injectable()
export class WikiSyncDeletionHook
  extends ContentDeletionHook
  implements OnModuleInit
{
  constructor(
    private readonly hooks: ContentDeletionHooks,
    private readonly cleanUp: CleanUpDeletedEntityUseCase,
    private readonly log: SyncLog,
  ) {
    super();
  }

  onModuleInit(): void {
    this.hooks.register(this);
  }

  async contentDeleted(resource: Resource, id: string): Promise<void> {
    try {
      await this.cleanUp.execute(resource, id);
    } catch (error) {
      this.log.error(
        `wiki-sync clean-up for ${resource}/${id} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
