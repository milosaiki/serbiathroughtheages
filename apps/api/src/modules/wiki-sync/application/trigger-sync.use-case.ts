import { Injectable } from '@nestjs/common';
import type { SyncRun, SyncRunScope, SyncTrigger } from '@srb/contracts';
import { AppConfig } from '../../../shared/config/app-config.js';
import { GetContentUseCase } from '../../content/application/get-content.use-case.js';
import { safeRunError } from '../domain/sync-run.js';
import {
  SyncAlreadyRunningError,
  syncNotConfigured,
} from '../domain/wiki-sync.errors.js';
import { ArticleExtractor } from './ports/article-extractor.port.js';
import {
  SyncLock,
  SyncLog,
  SyncRunRepository,
} from './ports/repositories.port.js';
import { RunEntitySyncUseCase } from './run-entity-sync.use-case.js';
import { RunSyncUseCase } from './run-sync.use-case.js';

export const INTERRUPTED = 'interrupted';

/**
 * Starts a run and returns at once (202); the run continues in-process. One run at a time across
 * instances, full or per record: the advisory lock is held for the whole run, so a `running` row
 * found while holding it belongs to a dead process and is failed ("interrupted"). With a scope the
 * run covers that one record (404 before anything else when it does not exist).
 */
@Injectable()
export class TriggerSyncUseCase {
  private current: Promise<void> | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly lock: SyncLock,
    private readonly runs: SyncRunRepository,
    private readonly runSync: RunSyncUseCase,
    private readonly runEntitySync: RunEntitySyncUseCase,
    private readonly getContent: GetContentUseCase,
    private readonly extractor: ArticleExtractor,
    private readonly log: SyncLog,
  ) {}

  async execute(input: {
    trigger: SyncTrigger;
    triggeredBy: string | null;
    scope?: SyncRunScope;
  }): Promise<SyncRun> {
    if (this.config.wikiSync.userAgent === null) {
      throw syncNotConfigured();
    }
    const scope = input.scope ?? null;
    if (scope) {
      await this.getContent.execute(scope.entityType, scope.entityId);
    }
    const lock = await this.lock.tryAcquire();
    if (!lock) {
      throw new SyncAlreadyRunningError();
    }

    let run: SyncRun;
    try {
      const orphaned = await this.runs.failRunning(INTERRUPTED);
      if (orphaned > 0) {
        this.log.warn(
          `marked ${orphaned} orphaned running sync run(s) as failed`,
        );
      }
      run = await this.runs.create({
        trigger: input.trigger,
        triggeredBy: input.triggeredBy,
        llmEnabled: this.extractor.enabled,
        scope,
      });
    } catch (error) {
      await lock.release();
      throw error;
    }

    const work = scope
      ? this.runEntitySync.execute(run.id, scope)
      : this.runSync.execute(run.id);
    this.current = work
      .finally(() => lock.release())
      .catch((error: unknown) =>
        this.log.error(
          `releasing the sync lock failed: ${safeRunError(error)}`,
        ),
      )
      .finally(() => {
        this.current = null;
      });
    return run;
  }

  /** Resolves once the in-process run, if any, has finished. For shutdown and tests. */
  whenIdle(): Promise<void> {
    return this.current ?? Promise.resolve();
  }
}
