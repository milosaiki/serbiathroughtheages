import {
  Injectable,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { AppConfig } from '../../../shared/config/app-config.js';
import { SyncLog } from '../application/ports/repositories.port.js';
import { RecoverStaleRunsUseCase } from '../application/recover-stale-runs.use-case.js';
import { TriggerSyncUseCase } from '../application/trigger-sync.use-case.js';
import { SyncAlreadyRunningError } from '../domain/wiki-sync.errors.js';

const JOB_NAME = 'wiki-sync';

/**
 * Delivery for the background job: stale-run recovery on boot, and the WIKI_SYNC_CRON schedule (UTC)
 * when WIKI_SYNC_ENABLED. Thin: both just call a use case.
 */
@Injectable()
export class WikiSyncScheduler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private job: CronJob | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly registry: SchedulerRegistry,
    private readonly trigger: TriggerSyncUseCase,
    private readonly recover: RecoverStaleRunsUseCase,
    private readonly log: SyncLog,
  ) {}

  onApplicationBootstrap(): void {
    // Not awaited: an unreachable database must not hold up boot.
    void this.recoverStaleRuns();
    if (!this.config.wikiSync.enabled) {
      this.log.info(
        'Wikipedia sync schedule is off (WIKI_SYNC_ENABLED=false); manual runs still work',
      );
      return;
    }
    this.job = CronJob.from({
      cronTime: this.config.wikiSync.cron,
      onTick: () => this.tick(),
      timeZone: 'UTC',
      waitForCompletion: true,
      start: false,
    });
    this.registry.addCronJob(JOB_NAME, this.job);
    this.job.start();
    this.log.info(
      `Wikipedia sync scheduled: "${this.config.wikiSync.cron}" (UTC)`,
    );
  }

  onModuleDestroy(): void {
    void this.job?.stop();
  }

  private async recoverStaleRuns(): Promise<void> {
    try {
      const recovered = await this.recover.execute();
      if (recovered > 0) {
        this.log.warn(
          `marked ${recovered} stale running sync run(s) as failed (interrupted)`,
        );
      }
    } catch (error) {
      this.log.error(
        `stale sync run recovery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async tick(): Promise<void> {
    try {
      const run = await this.trigger.execute({
        trigger: 'schedule',
        triggeredBy: null,
      });
      this.log.info(`scheduled sync run ${run.id} started`);
    } catch (error) {
      if (error instanceof SyncAlreadyRunningError) {
        this.log.info('scheduled sync skipped: a run is already in progress');
        return;
      }
      this.log.error(
        `scheduled sync could not start: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
