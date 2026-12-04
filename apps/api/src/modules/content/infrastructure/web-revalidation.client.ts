import { Injectable, Logger } from '@nestjs/common';
import {
  ATLAS_CACHE_TAG,
  REVALIDATE_SECRET_HEADER,
  type RevalidatePayload,
} from '@srb/contracts';
import { AppConfig } from '../../../shared/config/app-config.js';

const TIMEOUT_MS = 3000;

/** Fire-and-forget POST to the web app's revalidation webhook. Never throws, never blocks the caller. */
@Injectable()
export class WebRevalidationClient {
  private readonly logger = new Logger(WebRevalidationClient.name);

  constructor(private readonly config: AppConfig) {}

  revalidateAtlas(): void {
    const target = this.config.revalidation;
    if (!target) {
      return;
    }
    this.post(target.url, target.secret).catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Web revalidation failed (${target.url}): ${reason}`);
    });
  }

  private async post(url: string, secret: string): Promise<void> {
    const payload: RevalidatePayload = { tags: [ATLAS_CACHE_TAG] };
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [REVALIDATE_SECRET_HEADER]: secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
  }
}
