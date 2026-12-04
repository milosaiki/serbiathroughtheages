import { Injectable } from '@nestjs/common';
import { contentNotFound } from '../domain/content.errors.js';
import { ContentRepository } from '../domain/content.repository.js';
import type { Entity, Resource } from '../domain/content.types.js';

@Injectable()
export class GetContentUseCase {
  constructor(private readonly repository: ContentRepository) {}

  async execute<R extends Resource>(
    resource: R,
    id: string,
  ): Promise<Entity<R>> {
    const entity = await this.repository.findById(resource, id);
    if (!entity) {
      throw contentNotFound(resource, id);
    }
    return entity;
  }
}
