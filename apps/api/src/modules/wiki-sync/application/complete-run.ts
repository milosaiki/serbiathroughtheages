// The one way a run ends (full or per record): finished as succeeded / partial / failed, never thrown.
import { type RunStatsRecorder, safeRunError } from '../domain/sync-run.js';
import { SyncLog, SyncRunRepository } from './ports/repositories.port.js';
import { PublicAtlas } from './ports/public-atlas.port.js';

export type RunCompletionDeps = {
  readonly runs: SyncRunRepository;
  readonly publicAtlas: PublicAtlas;
  readonly log: SyncLog;
};

/**
 * Runs `pipeline` and records the outcome on the run row: succeeded or partial (any warning) with
 * the stats, or failed with a safe error message. Never throws. Even a run that failed later may
 * have attached images, which the public atlas now shows, so it is refreshed whenever any were.
 */
export async function completeRun(
  deps: RunCompletionDeps,
  runId: string,
  recorder: RunStatsRecorder,
  pipeline: () => Promise<void>,
): Promise<void> {
  const { runs, publicAtlas, log } = deps;
  try {
    await pipeline();
    await runs.finish(runId, {
      status: recorder.status(),
      stats: recorder.snapshot(),
      error: null,
    });
    log.info(
      `sync run ${runId} ${recorder.status()}: ${JSON.stringify({ ...recorder.snapshot(), warnings: recorder.snapshot().warnings.length })}`,
    );
  } catch (error) {
    log.error(
      `sync run ${runId} failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
    );
    await runs
      .finish(runId, {
        status: 'failed',
        stats: recorder.snapshot(),
        error: safeRunError(error),
      })
      .catch((finishError: unknown) =>
        log.error(
          `could not record the failure of run ${runId}: ${safeRunError(finishError)}`,
        ),
      );
  }
  if (recorder.snapshot().imagesAttached > 0) {
    publicAtlas.mediaChanged();
  }
}
