import { Injectable } from '@nestjs/common';
import { AtlasCache } from '../../atlas/application/atlas-cache.port.js';
import { ContentChangedNotifier } from '../domain/content-changed.notifier.js';
import { WebRevalidationClient } from './web-revalidation.client.js';

/**
 * ADAPTER: after a write, drop the in-process atlas cache first, then ping the web app. Exported for
 * other features whose data the atlas includes (wiki-sync media), through their own ports.
 */
@Injectable()
export class AtlasRefreshNotifier extends ContentChangedNotifier {
  constructor(
    private readonly atlasCache: AtlasCache,
    private readonly web: WebRevalidationClient,
  ) {
    super();
  }

  contentChanged(): void {
    this.refreshAtlas();
  }

  /** Never throws, never blocks: the web ping is fire-and-forget. */
  refreshAtlas(): void {
    this.atlasCache.invalidate();
    this.web.revalidateAtlas();
  }
}
