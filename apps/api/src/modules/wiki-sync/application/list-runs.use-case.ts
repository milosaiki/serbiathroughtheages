import { Injectable } from '@nestjs/common';
import type { SyncRun, SyncRunScope } from '@srb/contracts';
import { SyncRunRepository } from './ports/repositories.port.js';

export const RUN_LIST_LIMIT = 50;

/** GET /sync/runs: the latest 50, newest first; with a scope, only that record's per-record runs. */
@Injectable()
export class ListRunsUseCase {
  constructor(private readonly runs: SyncRunRepository) {}

  execute(scope?: SyncRunScope): Promise<SyncRun[]> {
    return this.runs.listLatest(RUN_LIST_LIMIT, scope);
  }
}
