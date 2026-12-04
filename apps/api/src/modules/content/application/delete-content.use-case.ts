import { Injectable } from '@nestjs/common';
import { ContentChangedNotifier } from '../domain/content-changed.notifier.js';
import { ContentDeletionHook } from '../domain/content-deletion.hook.js';
import {
  contentNotFound,
  contentStillReferenced,
} from '../domain/content.errors.js';
import { ContentRepository } from '../domain/content.repository.js';
import type { Resource } from '../domain/content.types.js';
import { ReferenceIntegrity } from './reference-integrity.js';

@Injectable()
export class DeleteContentUseCase {
  constructor(
    private readonly repository: ContentRepository,
    private readonly integrity: ReferenceIntegrity,
    private readonly notifier: ContentChangedNotifier,
    private readonly deletionHook: ContentDeletionHook,
  ) {}

  async execute(resource: Resource, id: string): Promise<void> {
    if (!(await this.repository.findById(resource, id))) {
      throw contentNotFound(resource, id);
    }
    const references = await this.integrity.inboundReferences(resource, id);
    if (references.length > 0) {
      throw contentStillReferenced(resource, id, references);
    }

    await this.repository.delete(resource, id);
    await this.deletionHook.contentDeleted(resource, id);
    this.notifier.contentChanged({ resource, id, action: 'deleted' });
  }
}
