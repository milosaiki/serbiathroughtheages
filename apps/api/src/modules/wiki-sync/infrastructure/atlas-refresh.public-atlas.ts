import { Injectable } from '@nestjs/common';
import { AtlasRefreshNotifier } from '../../content/infrastructure/atlas-refresh.notifier.js';
import { PublicAtlas } from '../application/ports/public-atlas.port.js';

/** ADAPTER: the same refresh content writes trigger (atlas cache first, then the web revalidation webhook). */
@Injectable()
export class AtlasRefreshPublicAtlas extends PublicAtlas {
  constructor(private readonly refresher: AtlasRefreshNotifier) {
    super();
  }

  mediaChanged(): void {
    this.refresher.refreshAtlas();
  }
}
