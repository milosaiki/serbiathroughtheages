import { Injectable } from '@nestjs/common';
import { ContentRepository } from '../domain/content.repository.js';
import type { Entity, Resource } from '../domain/content.types.js';

@Injectable()
export class ListContentUseCase {
  constructor(private readonly repository: ContentRepository) {}

  execute<R extends Resource>(resource: R): Promise<Entity<R>[]> {
    return this.repository.list(resource);
  }
}
