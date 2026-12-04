// Wiki link use cases: get / set (pin by hand) / delete. Small and closely related, so kept together.
import { Injectable } from '@nestjs/common';
import type { WikiLink } from '@srb/contracts';
import { ServiceUnavailableError } from '../../../shared/errors/domain-errors.js';
import { AppConfig } from '../../../shared/config/app-config.js';
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import { type EntityRef, wikipediaUrl } from '../domain/sync-entity.js';
import { normalizeTitle } from '../domain/title-normalization.js';
import {
  syncNotConfigured,
  wikiLinkNotFound,
  wikipediaPageMissing,
} from '../domain/wiki-sync.errors.js';
import type { ResolvedPage } from '../domain/wiki-page.js';
import {
  MediaRepository,
  SuggestionRepository,
  type WikiLinkRecord,
  WikiLinkRepository,
} from './ports/repositories.port.js';
import { PublicAtlas } from './ports/public-atlas.port.js';
import { WikipediaClient } from './ports/wikimedia.ports.js';

export function toWikiLink(record: WikiLinkRecord): WikiLink {
  return {
    entityType: record.entityType,
    entityId: record.entityId,
    wikipediaTitle: record.wikipediaTitle,
    wikidataId: record.wikidataId,
    url: wikipediaUrl(record.wikipediaTitle),
    method: record.method,
    lastSyncedAt: record.lastSyncedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class GetWikiLinkUseCase {
  constructor(private readonly links: WikiLinkRepository) {}

  async execute(ref: EntityRef): Promise<WikiLink> {
    const link = await this.links.find(ref);
    if (!link) {
      throw wikiLinkNotFound(ref.entityType, ref.entityId);
    }
    return toWikiLink(link);
  }
}

/**
 * PUT: pins a page by hand (method admin; the job never re-matches it). The title is resolved live;
 * 400 if the page does not exist. Switching to a different page drops the old page's visible images.
 */
@Injectable()
export class SetWikiLinkUseCase {
  constructor(
    private readonly config: AppConfig,
    private readonly getContent: GetContentUseCase,
    private readonly wikipedia: WikipediaClient,
    private readonly links: WikiLinkRepository,
    private readonly media: MediaRepository,
    private readonly suggestions: SuggestionRepository,
    private readonly publicAtlas: PublicAtlas,
  ) {}

  async execute(ref: EntityRef, wikipediaTitle: string): Promise<WikiLink> {
    await this.getContent.execute(ref.entityType, ref.entityId);
    const page = await this.resolve(wikipediaTitle);
    if (!page?.exists) {
      throw wikipediaPageMissing();
    }
    const previous = await this.links.find(ref);
    const saved = await this.links.save({
      ...ref,
      wikipediaTitle: page.title,
      wikidataId: page.wikidataId,
      method: 'admin',
      lastSyncedAt: null,
    });
    if (
      previous &&
      normalizeTitle(previous.wikipediaTitle) !== normalizeTitle(page.title) &&
      (await this.media.deleteFor(ref, { includeHidden: false })) > 0
    ) {
      this.publicAtlas.mediaChanged();
    }
    await this.suggestions.supersedePendingLinks(ref, null);
    return toWikiLink(saved);
  }

  private async resolve(title: string): Promise<ResolvedPage | undefined> {
    if (this.config.wikiSync.userAgent === null) {
      throw syncNotConfigured();
    }
    try {
      return (await this.wikipedia.resolveTitles([title])).get(title);
    } catch {
      throw new ServiceUnavailableError(
        'Wikipedia could not be reached to check the title; try again',
      );
    }
  }
}

/** DELETE: the record can be auto-matched again on the next run; images from the old page are dropped (hidden ones kept). */
@Injectable()
export class DeleteWikiLinkUseCase {
  constructor(
    private readonly links: WikiLinkRepository,
    private readonly media: MediaRepository,
    private readonly publicAtlas: PublicAtlas,
  ) {}

  async execute(ref: EntityRef): Promise<void> {
    if (
      (await this.links.delete(ref)) &&
      (await this.media.deleteFor(ref, { includeHidden: false })) > 0
    ) {
      this.publicAtlas.mediaChanged();
    }
  }
}
