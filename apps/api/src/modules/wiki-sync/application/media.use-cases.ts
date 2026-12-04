// Media use cases: list an entity's images (hidden included) and hide/unhide one.
import { Injectable } from '@nestjs/common';
import type { MediaImage } from '@srb/contracts';
import type { EntityRef } from '../domain/sync-entity.js';
import { mediaNotFound } from '../domain/wiki-sync.errors.js';
import { PublicAtlas } from './ports/public-atlas.port.js';
import { MediaRepository } from './ports/repositories.port.js';

@Injectable()
export class ListMediaUseCase {
  constructor(private readonly media: MediaRepository) {}

  execute(ref: EntityRef): Promise<MediaImage[]> {
    return this.media.listFor(ref);
  }
}

/**
 * PATCH /media/:id. Hidden rows stay in the table so the job never re-attaches them. The public
 * atlas shows visible images only, so it is refreshed.
 */
@Injectable()
export class UpdateMediaUseCase {
  constructor(
    private readonly media: MediaRepository,
    private readonly publicAtlas: PublicAtlas,
  ) {}

  async execute(id: string, hidden: boolean): Promise<MediaImage> {
    const updated = await this.media.setHidden(id, hidden);
    if (!updated) {
      throw mediaNotFound(id);
    }
    this.publicAtlas.mediaChanged();
    return updated;
  }
}
