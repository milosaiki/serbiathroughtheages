import { sampleAtlas } from '../../../../test/support/fixtures.js';
import { AtlasSnapshot } from '../domain/atlas-snapshot.js';
import { InMemoryAtlasCache } from './in-memory-atlas.cache.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('InMemoryAtlasCache', () => {
  const snapshot = AtlasSnapshot.of(sampleAtlas());

  it('serves from cache until the TTL expires', async () => {
    let now = 0;
    const cache = new InMemoryAtlasCache(60_000, () => now);
    const load = vi.fn(() => Promise.resolve(snapshot));

    await cache.getOrLoad(load);
    now = 59_999;
    await cache.getOrLoad(load);
    expect(load).toHaveBeenCalledTimes(1);

    now = 60_000;
    await cache.getOrLoad(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('reloads after invalidate()', async () => {
    const cache = new InMemoryAtlasCache();
    const load = vi.fn(() => Promise.resolve(snapshot));
    await cache.getOrLoad(load);
    cache.invalidate();
    await cache.getOrLoad(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent loads', async () => {
    const cache = new InMemoryAtlasCache();
    const pending = deferred<AtlasSnapshot>();
    const load = vi.fn(() => pending.promise);
    const both = Promise.all([cache.getOrLoad(load), cache.getOrLoad(load)]);
    pending.resolve(snapshot);
    await both;
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not cache a load that started before an invalidation', async () => {
    const cache = new InMemoryAtlasCache();
    const stale = deferred<AtlasSnapshot>();
    const first = cache.getOrLoad(() => stale.promise);
    cache.invalidate();
    stale.resolve(snapshot);
    await first;

    const fresh = vi.fn(() => Promise.resolve(snapshot));
    await cache.getOrLoad(fresh);
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it('gives identical content the same version', () => {
    expect(AtlasSnapshot.of(sampleAtlas()).edition('en').version).toBe(
      snapshot.edition('en').version,
    );
  });
});
