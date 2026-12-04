import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ContentChangedNotifier } from '../domain/content-changed.notifier.js';
import { contentAlreadyExists } from '../domain/content.errors.js';
import { ContentRepository } from '../domain/content.repository.js';
import type { CreateInput, Entity, Resource } from '../domain/content.types.js';
import { definitionOf } from '../domain/resource-definitions.js';
import { ReferenceIntegrity } from './reference-integrity.js';

@Injectable()
export class CreateContentUseCase {
  constructor(
    private readonly repository: ContentRepository,
    private readonly integrity: ReferenceIntegrity,
    private readonly notifier: ContentChangedNotifier,
  ) {}

  async execute<R extends Resource>(
    resource: R,
    input: CreateInput<R>,
  ): Promise<Entity<R>> {
    const definition = definitionOf(resource);
    const entity = definition.fromCreate(input, randomUUID);

    if (
      !definition.serverGeneratedId &&
      (await this.repository.findById(resource, entity.id))
    ) {
      throw contentAlreadyExists(resource, entity.id);
    }
    await this.integrity.assertReferencesExist(resource, entity);

    const created = await this.repository.create(resource, entity);
    this.notifier.contentChanged({
      resource,
      id: created.id,
      action: 'created',
    });
    return created;
  }
}
