import { Injectable } from '@nestjs/common';
import { ContentChangedNotifier } from '../domain/content-changed.notifier.js';
import { contentNotFound } from '../domain/content.errors.js';
import { ContentRepository } from '../domain/content.repository.js';
import type { Entity, Resource, UpdateInput } from '../domain/content.types.js';
import { definitionOf } from '../domain/resource-definitions.js';
import { ReferenceIntegrity } from './reference-integrity.js';

@Injectable()
export class UpdateContentUseCase {
  constructor(
    private readonly repository: ContentRepository,
    private readonly integrity: ReferenceIntegrity,
    private readonly notifier: ContentChangedNotifier,
  ) {}

  async execute<R extends Resource>(
    resource: R,
    id: string,
    input: UpdateInput<R>,
  ): Promise<Entity<R>> {
    if (!(await this.repository.findById(resource, id))) {
      throw contentNotFound(resource, id);
    }
    const entity = definitionOf(resource).fromUpdate(id, input);
    await this.integrity.assertReferencesExist(resource, entity);

    const updated = await this.repository.update(resource, entity);
    this.notifier.contentChanged({ resource, id, action: 'updated' });
    return updated;
  }
}
