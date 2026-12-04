import { Injectable } from '@nestjs/common';
import type { SyncRun } from '@srb/contracts';
import { runNotFound } from '../domain/wiki-sync.errors.js';
import { SyncRunRepository } from './ports/repositories.port.js';

@Injectable()
export class GetRunUseCase {
  constructor(private readonly runs: SyncRunRepository) {}

  async execute(id: string): Promise<SyncRun> {
    const run = await this.runs.findById(id);
    if (!run) {
      throw runNotFound(id);
    }
    return run;
  }
}
