// Source use cases: global sources the full run reads, and extra source URLs per record. Small and
// closely related, so kept together.
import { Injectable } from '@nestjs/common';
import {
  type EntitySource,
  type EntitySourceCreate,
  MAX_ENTITY_SOURCES,
  type SyncSource,
  type SyncSourceCreate,
  type SyncSourceUpdate,
} from '@srb/contracts';
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import type { EntityRef } from '../domain/sync-entity.js';
import {
  entitySourceNotFound,
  SourceLimitError,
  syncSourceNotFound,
} from '../domain/wiki-sync.errors.js';
import {
  EntitySourceRepository,
  SyncSourceRepository,
} from './ports/repositories.port.js';

@Injectable()
export class ListSyncSourcesUseCase {
  constructor(private readonly sources: SyncSourceRepository) {}

  execute(): Promise<SyncSource[]> {
    return this.sources.list();
  }
}

/** POST: appended after the last source; 409 source_exists for a URL already listed. */
@Injectable()
export class CreateSyncSourceUseCase {
  constructor(private readonly sources: SyncSourceRepository) {}

  execute(input: SyncSourceCreate): Promise<SyncSource> {
    return this.sources.create({ url: input.url, label: input.label ?? null });
  }
}

/** PATCH: label (null clears it), enabled, sort. 404 for an unknown id. */
@Injectable()
export class UpdateSyncSourceUseCase {
  constructor(private readonly sources: SyncSourceRepository) {}

  async execute(id: string, patch: SyncSourceUpdate): Promise<SyncSource> {
    const updated = await this.sources.update(id, patch);
    if (!updated) {
      throw syncSourceNotFound(id);
    }
    return updated;
  }
}

@Injectable()
export class DeleteSyncSourceUseCase {
  constructor(private readonly sources: SyncSourceRepository) {}

  async execute(id: string): Promise<void> {
    if (!(await this.sources.delete(id))) {
      throw syncSourceNotFound(id);
    }
  }
}

/** A record's extra sources, oldest first (the order the per-record sync reads them in). */
@Injectable()
export class ListEntitySourcesUseCase {
  constructor(private readonly sources: EntitySourceRepository) {}

  execute(ref: EntityRef): Promise<EntitySource[]> {
    return this.sources.listFor(ref);
  }
}

/**
 * POST: 404 when the record does not exist, 400 source_limit at MAX_ENTITY_SOURCES, 409
 * source_exists when the record already has the URL.
 */
@Injectable()
export class CreateEntitySourceUseCase {
  constructor(
    private readonly getContent: GetContentUseCase,
    private readonly sources: EntitySourceRepository,
  ) {}

  async execute(
    ref: EntityRef,
    input: EntitySourceCreate,
  ): Promise<EntitySource> {
    await this.getContent.execute(ref.entityType, ref.entityId);
    // Count and insert together, serialised per record: two concurrent adds can't both pass.
    const created = await this.sources.createWithinLimit(
      ref,
      { url: input.url, label: input.label ?? null },
      MAX_ENTITY_SOURCES,
    );
    if (created === 'limit') {
      throw new SourceLimitError();
    }
    return created;
  }
}

@Injectable()
export class DeleteEntitySourceUseCase {
  constructor(private readonly sources: EntitySourceRepository) {}

  async execute(ref: EntityRef, id: string): Promise<void> {
    if (!(await this.sources.delete(ref, id))) {
      throw entitySourceNotFound(id);
    }
  }
}
