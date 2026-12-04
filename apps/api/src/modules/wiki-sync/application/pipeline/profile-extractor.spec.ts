import {
  FakeArticleExtractor,
  InMemoryExtractionCache,
  SilentSyncLog,
} from '../../../../../test/support/wiki-sync-fakes.js';
import { RunStatsRecorder } from '../../domain/sync-run.js';
import type { ProfileInput } from '../ports/article-extractor.port.js';
import {
  ProfileExtractor,
  profileCacheKey,
} from './profile-extractor.service.js';

const URL = 'https://en.wikipedia.org/wiki/Stefan_Nemanja';
const TEXT =
  'Stefan Nemanja was the Grand Župan of the Serbian Grand Principality from 1166 to 1196. He founded the Studenica Monastery around 1190.';

const INPUT: ProfileInput = {
  entityType: 'people',
  name: 'Stefan Nemanja',
  current: { title: 'Serbian prince', bio: '', facts: ['Born at Ribnica'] },
  sources: [{ url: URL, text: TEXT }],
};

function setup() {
  const extractor = new FakeArticleExtractor(true);
  const cache = new InMemoryExtractionCache();
  const log = new SilentSyncLog();
  return {
    extractor,
    cache,
    log,
    service: new ProfileExtractor(extractor, cache, log),
  };
}

describe('ProfileExtractor', () => {
  it('serves a second identical call from the cache without calling the model', async () => {
    const { extractor, service } = setup();
    extractor.respondProfile({
      fields: [
        {
          field: 'title',
          value: 'Grand Župan of Serbia',
          sourceUrl: URL,
          quote: 'the Grand Župan of the Serbian Grand Principality',
        },
      ],
      items: [],
      events: [],
    });
    const first = new RunStatsRecorder();
    const second = new RunStatsRecorder();

    const a = await service.extract(INPUT, first);
    const b = await service.extract(
      // Same values, other key order: still the same entry.
      {
        ...INPUT,
        current: {
          facts: ['Born at Ribnica'],
          bio: '',
          title: 'Serbian prince',
        },
      },
      second,
    );

    expect(extractor.profileCalls).toHaveLength(1);
    expect(b).toEqual(a);
    expect(a?.fields).toHaveLength(1);
    expect(first.snapshot()).toMatchObject({
      llmCalls: 1,
      llmCacheHits: 0,
      llmCostUsd: 0.06,
    });
    expect(second.snapshot()).toMatchObject({
      llmCalls: 0,
      llmCacheHits: 1,
      llmCostUsd: 0,
    });
  });

  it('misses the cache when the current values change', async () => {
    const { extractor, service } = setup();
    await service.extract(INPUT, new RunStatsRecorder());
    await service.extract(
      { ...INPUT, current: { ...INPUT.current, title: 'Grand Župan' } },
      new RunStatsRecorder(),
    );
    expect(extractor.profileCalls).toHaveLength(2);
  });

  it('keys on sources, prompt version and model too', () => {
    const base = profileCacheKey(INPUT, 'v1', 'm');
    expect(profileCacheKey(INPUT, 'v1', 'm')).toBe(base);
    expect(profileCacheKey(INPUT, 'v2', 'm')).not.toBe(base);
    expect(profileCacheKey(INPUT, 'v1', 'other')).not.toBe(base);
    expect(
      profileCacheKey(
        { ...INPUT, sources: [{ url: URL, text: `${TEXT} More.` }] },
        'v1',
        'm',
      ),
    ).not.toBe(base);
  });

  it('drops proposals with a non-verbatim quote, an unchanged value or a known fact', async () => {
    const { extractor, service, log } = setup();
    extractor.respondProfile({
      fields: [
        {
          field: 'title',
          value: 'Serbian prince',
          sourceUrl: URL,
          quote: 'Grand Župan',
        },
        {
          field: 'bio',
          value: 'A ruler.',
          sourceUrl: URL,
          quote: 'not in the source at all',
        },
        {
          field: 'reignLabel',
          value: '1166–1196',
          sourceUrl: URL,
          quote: 'from 1166 to 1196',
        },
      ],
      items: [
        {
          field: 'facts',
          fact: 'born at  Ribnica',
          sourceUrl: URL,
          quote: 'Stefan Nemanja',
        },
        {
          field: 'facts',
          fact: 'Founded Studenica (c. 1190)',
          sourceUrl: URL,
          quote: 'He founded the Studenica Monastery around 1190',
        },
      ],
      events: [],
    });

    const profile = await service.extract(INPUT, new RunStatsRecorder());

    expect(profile?.fields.map((f) => f.field)).toEqual(['reignLabel']);
    expect(profile?.items).toHaveLength(1);
    expect(log.lines.filter((l) => l.includes('dropped'))).toHaveLength(3);
  });

  it('records a warning and returns null when the model refuses or stays invalid', async () => {
    const { extractor, service } = setup();
    const usage = {
      inputTokens: 100,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.001,
    };
    extractor.profileOutcome = { kind: 'refused', usage };
    const refused = new RunStatsRecorder();
    expect(await service.extract(INPUT, refused)).toBeNull();
    expect(refused.snapshot().warnings[0]).toContain('the model refused');
    expect(refused.snapshot().llmCalls).toBe(1);

    extractor.profileOutcome = { kind: 'invalid', usage, issues: '- bad' };
    const invalid = new RunStatsRecorder();
    expect(await service.extract(INPUT, invalid)).toBeNull();
    expect(invalid.snapshot().warnings[0]).toContain('invalid model output');
  });

  it('skips the call for types with no text targets and for empty sources', async () => {
    const { extractor, service } = setup();
    expect(
      await service.extract(
        { ...INPUT, entityType: 'cities' },
        new RunStatsRecorder(),
      ),
    ).toEqual({ fields: [], items: [], events: [] });
    expect(
      await service.extract(
        { ...INPUT, sources: [{ url: URL, text: '  ' }] },
        new RunStatsRecorder(),
      ),
    ).toEqual({ fields: [], items: [], events: [] });
    expect(extractor.profileCalls).toHaveLength(0);
  });
});
