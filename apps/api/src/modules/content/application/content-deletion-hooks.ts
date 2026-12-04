import { Injectable } from '@nestjs/common';
import { ContentDeletionHook } from '../domain/content-deletion.hook.js';
import type { Resource } from '../domain/content.types.js';

/**
 * The bound ContentDeletionHook: fans out to hooks other features register at module init. This keeps
 * the dependency one-way (features that depend on content register here; content imports none of them).
 */
@Injectable()
export class ContentDeletionHooks extends ContentDeletionHook {
  private readonly hooks: ContentDeletionHook[] = [];

  register(hook: ContentDeletionHook): void {
    this.hooks.push(hook);
  }

  async contentDeleted(resource: Resource, id: string): Promise<void> {
    for (const hook of this.hooks) {
      await hook.contentDeleted(resource, id);
    }
  }
}
