import type { AtlasSnapshot } from '../domain/atlas-snapshot.js';

/** PORT: holds the current atlas snapshot. Exported by AtlasModule so content writes can invalidate it. */
export abstract class AtlasCache {
  /** Returns the cached snapshot, or runs `load` (deduplicated across concurrent callers) and caches it. */
  abstract getOrLoad(
    load: () => Promise<AtlasSnapshot>,
  ): Promise<AtlasSnapshot>;
  /** Drops the snapshot. A load already in flight when this is called is not cached. */
  abstract invalidate(): void;
}
