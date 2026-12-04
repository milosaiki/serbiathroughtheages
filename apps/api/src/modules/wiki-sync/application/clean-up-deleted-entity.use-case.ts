import { Injectable } from '@nestjs/common';
import {
  SYNC_ENTITY_TYPES,
  type Resource,
  type SyncEntityType,
} from '@srb/contracts';
import {
  EntitySourceRepository,
  MediaRepository,
  SuggestionRepository,
  WikiLinkRepository,
} from './ports/repositories.port.js';

function isSyncEntityType(resource: Resource): resource is SyncEntityType {
  return (SYNC_ENTITY_TYPES as readonly string[]).includes(resource);
}

/**
 * A content entity was deleted: drop its wiki link, all its media (hidden too), its extra sources and
 * its pending suggestions.
 */
@Injectable()
export class CleanUpDeletedEntityUseCase {
  constructor(
    private readonly links: WikiLinkRepository,
    private readonly media: MediaRepository,
    private readonly suggestions: SuggestionRepository,
    private readonly entitySources: EntitySourceRepository,
  ) {}

  async execute(resource: Resource, id: string): Promise<void> {
    if (!isSyncEntityType(resource)) {
      return;
    }
    const ref = { entityType: resource, entityId: id };
    await this.links.delete(ref);
    await this.media.deleteFor(ref, { includeHidden: true });
    await this.entitySources.deleteFor(ref);
    await this.suggestions.deletePendingFor(ref);
  }
}
