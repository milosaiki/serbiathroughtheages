import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../../shared/config/app-config.js';
import { SyncLock, SyncRunRepository } from './ports/repositories.port.js';
import { INTERRUPTED } from './trigger-sync.use-case.js';

/**
 * Crash recovery on boot: `running` rows older than WIKI_SYNC_STALE_MINUTES are marked failed
 * ("interrupted"), but only while holding the lock, so a live run on another instance is never touched.
 */
@Injectable()
export class RecoverStaleRunsUseCase {
  constructor(
    private readonly config: AppConfig,
    private readonly lock: SyncLock,
    private readonly runs: SyncRunRepository,
  ) {}

  async execute(now: Date = new Date()): Promise<number> {
    const lock = await this.lock.tryAcquire();
    if (!lock) {
      return 0;
    }
    try {
      const cutoff = new Date(
        now.getTime() - this.config.wikiSync.staleMinutes * 60_000,
      );
      return await this.runs.failRunning(INTERRUPTED, cutoff);
    } finally {
      await lock.release();
    }
  }
}
