// Run warnings are shown to admins and stored with the run, so they are built with safeRunError
// (secrets redacted, capped at 500 characters), never from raw error text.
import {
  FakeArticleExtractor,
  InMemoryExtractionCache,
  SilentSyncLog,
} from '../../../../test/support/wiki-sync-fakes.js';
import { wikiWorld } from '../../../../test/support/wiki-sync-fixtures.js';
import { RunStatsRecorder } from '../domain/sync-run.js';
import { ProfileExtractor } from './pipeline/profile-extractor.service.js';
import { SectionExtractor } from './pipeline/section-extractor.service.js';
import { RunLookups } from './run-lookups.js';

const SECRET = 'sk-ant-api03-THIS_IS_A_SECRET_KEY';
const leaky = () =>
  new Error(`401 invalid x-api-key ${SECRET} ${'detail '.repeat(200)}`);

function expectSafe(warnings: readonly string[]): void {
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).not.toContain(SECRET);
  expect(warnings[0]).toContain('[redacted]');
  // prefix + at most 500 characters of the error
  expect(warnings[0].length).toBeLessThan(600);
}

describe('run warnings built from errors', () => {
  it('ProfileExtractor redacts and caps the error', async () => {
    const extractor = new FakeArticleExtractor(true);
    vi.spyOn(extractor, 'extractProfile').mockRejectedValue(leaky());
    const service = new ProfileExtractor(
      extractor,
      new InMemoryExtractionCache(),
      new SilentSyncLog(),
    );
    const recorder = new RunStatsRecorder();

    const result = await service.extract(
      {
        entityType: 'people',
        name: 'Stefan Nemanja',
        current: { bio: '' },
        sources: [{ url: 'https://history.example/a', text: 'Some text.' }],
      },
      recorder,
    );

    expect(result).toBeNull();
    expectSafe(recorder.snapshot().warnings);
  });

  it('SectionExtractor redacts and caps the error', async () => {
    const extractor = new FakeArticleExtractor(true);
    const cache = new InMemoryExtractionCache();
    vi.spyOn(cache, 'get').mockRejectedValue(leaky());
    const service = new SectionExtractor(
      extractor,
      cache,
      wikiWorld().wikipedia,
      new SilentSyncLog(),
    );
    const recorder = new RunStatsRecorder();

    const results = await service.extractAll(
      {
        title: 'History of Serbia',
        url: 'https://en.wikipedia.org/wiki/History_of_Serbia',
        links: [],
        sections: [
          {
            index: 1,
            heading: 'Middle Ages',
            text: 'Some text.',
            url: 'https://en.wikipedia.org/wiki/History_of_Serbia#Middle_Ages',
          },
        ],
      },
      recorder,
    );

    expect(results).toEqual([]);
    expectSafe(recorder.snapshot().warnings);
  });

  it('RunLookups redacts and caps a failed batch', async () => {
    const world = wikiWorld();
    vi.spyOn(world.wikipedia, 'resolveTitles').mockRejectedValue(leaky());
    const recorder = new RunStatsRecorder();
    const lookups = new RunLookups(
      world.wikipedia,
      world.wikidata,
      world.commons,
      recorder,
    );

    expect((await lookups.resolve(['Stefan Nemanja'])).size).toBe(0);
    expectSafe(recorder.snapshot().warnings);
  });
});
