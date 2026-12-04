import { AtlasCache } from '../application/atlas-cache.port.js';
import type { AtlasSnapshot } from '../domain/atlas-snapshot.js';

export const ATLAS_CACHE_TTL_MS = 60_000;

type Entry = { snapshot: AtlasSnapshot; expiresAt: number };

/**
 * ADAPTER: in-process cache. Invalidated on every admin write; the TTL is a safety net for
 * multi-instance deploys, where another instance's write cannot clear this one.
 */
export class InMemoryAtlasCache extends AtlasCache {
  private entry: Entry | null = null;
  private inflight: Promise<AtlasSnapshot> | null = null;
  /** Bumped on every invalidation, so a load that started earlier cannot repopulate stale data. */
  private generation = 0;

  constructor(
    private readonly ttlMs: number = ATLAS_CACHE_TTL_MS,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  getOrLoad(load: () => Promise<AtlasSnapshot>): Promise<AtlasSnapshot> {
    if (this.entry && this.entry.expiresAt > this.now()) {
      return Promise.resolve(this.entry.snapshot);
    }
    if (this.inflight) {
      return this.inflight;
    }
    const generation = this.generation;
    const pending = load()
      .then((snapshot) => {
        if (generation === this.generation) {
          this.entry = { snapshot, expiresAt: this.now() + this.ttlMs };
        }
        return snapshot;
      })
      .finally(() => {
        if (this.inflight === pending) {
          this.inflight = null;
        }
      });
    this.inflight = pending;
    return pending;
  }

  invalidate(): void {
    this.generation += 1;
    this.entry = null;
    this.inflight = null;
  }
}
