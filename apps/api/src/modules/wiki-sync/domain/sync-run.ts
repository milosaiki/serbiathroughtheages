// Run bookkeeping: stats accumulate as the pipeline goes; warnings decide "partial".
import type { SyncRunStats, SyncRunStatus } from '@srb/contracts';

export const MAX_WARNINGS = 50;

export function emptyStats(): SyncRunStats {
  return {
    sectionsRead: 0,
    entitiesMatched: 0,
    linksCreated: 0,
    imagesAttached: 0,
    suggestionsCreated: 0,
    llmCalls: 0,
    llmCacheHits: 0,
    llmInputTokens: 0,
    llmOutputTokens: 0,
    llmCostUsd: 0,
    warnings: [],
  };
}

type Counter = Exclude<keyof SyncRunStats, 'warnings' | 'llmCostUsd'>;

export type LlmUsage = {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly costUsd: number;
};

/** Mutable accumulator for one run. Warnings are non-fatal failures; any warning makes the run "partial". */
export class RunStatsRecorder {
  private readonly stats: SyncRunStats = emptyStats();
  private droppedWarnings = 0;

  add(counter: Counter, amount = 1): void {
    this.stats[counter] += amount;
  }

  /** One Claude call that was actually made (cache hits are counted separately). */
  addLlmCall(usage: LlmUsage): void {
    this.stats.llmCalls += 1;
    this.stats.llmInputTokens +=
      usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
    this.stats.llmOutputTokens += usage.outputTokens;
    this.stats.llmCostUsd =
      Math.round((this.stats.llmCostUsd + usage.costUsd) * 1e6) / 1e6;
  }

  warn(message: string): void {
    if (this.stats.warnings.length < MAX_WARNINGS - 1) {
      this.stats.warnings.push(message.slice(0, 300));
      return;
    }
    this.droppedWarnings += 1;
  }

  get hasWarnings(): boolean {
    return this.stats.warnings.length > 0;
  }

  status(): Extract<SyncRunStatus, 'succeeded' | 'partial'> {
    return this.hasWarnings ? 'partial' : 'succeeded';
  }

  snapshot(): SyncRunStats {
    const warnings = [...this.stats.warnings];
    if (this.droppedWarnings > 0) {
      warnings.push(`…and ${this.droppedWarnings} more warning(s)`);
    }
    return { ...this.stats, warnings };
  }
}

/** Error text stored on a failed run: a message only, no stack, capped, with anything key-like masked. */
export function safeRunError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/sk-[A-Za-z0-9_-]{8,}/g, '[redacted]').slice(0, 500);
}
