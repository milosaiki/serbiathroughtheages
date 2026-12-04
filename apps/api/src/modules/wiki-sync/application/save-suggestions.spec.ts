import type { SuggestionOrigin } from '@srb/contracts';
import { InMemorySuggestionRepository } from '../../../../test/support/wiki-sync-fakes.js';
import { fieldFingerprint, itemFingerprint } from '../domain/fingerprint.js';
import type { NewSuggestion } from '../domain/suggestion.js';
import { saveSuggestions } from './save-suggestions.js';

const RUN_1 = '9b2f6a64-0000-4000-8000-000000000001';
const RUN_2 = '9b2f6a64-0000-4000-8000-000000000002';

function field(
  entityId: string,
  name: string,
  proposed: unknown,
  origin: SuggestionOrigin = 'llm',
): NewSuggestion {
  return {
    kind: 'field',
    origin,
    entityType: 'people',
    entityId,
    proposal: { field: name, current: 'Old.', proposed },
    sourceUrl: 'https://history.example/page',
    evidence: origin === 'llm' ? 'a short verbatim quote' : null,
    fingerprint: fieldFingerprint('people', entityId, name, 'Old.', proposed),
  };
}

function statuses(
  repository: InMemorySuggestionRepository,
): Record<string, string> {
  return Object.fromEntries(
    repository
      .all()
      .map((row) => [
        row.kind === 'field'
          ? `${row.entityId}.${row.proposal.field}=${String(row.proposal.proposed)}`
          : row.id,
        row.status,
      ]),
  );
}

describe('saveSuggestions', () => {
  it('a new llm field suggestion supersedes the older pending one for the same entity and field only', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'First draft.'),
      field('nemanja', 'title', 'Grand Župan'),
      field('sava', 'bio', 'Sava draft.'),
    ]);

    const created = await saveSuggestions(repository, RUN_2, [
      field('nemanja', 'bio', 'Second draft.'),
    ]);

    expect(created).toBe(1);
    expect(statuses(repository)).toEqual({
      'nemanja.bio=First draft.': 'superseded',
      'nemanja.bio=Second draft.': 'pending',
      'nemanja.title=Grand Župan': 'pending',
      'sava.bio=Sava draft.': 'pending',
    });
  });

  it('re-proposing the same text keeps the pending suggestion (no new row, nothing superseded)', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'Same draft.'),
    ]);

    const created = await saveSuggestions(repository, RUN_2, [
      field('nemanja', 'bio', 'Same draft.'),
    ]);

    expect(created).toBe(0);
    expect(statuses(repository)).toEqual({
      'nemanja.bio=Same draft.': 'pending',
    });
  });

  it('several proposals for one field in a batch are all kept', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'Old draft.'),
    ]);

    await saveSuggestions(repository, RUN_2, [
      field('nemanja', 'bio', 'Draft A.'),
      field('nemanja', 'bio', 'Draft B.'),
    ]);

    expect(statuses(repository)).toEqual({
      'nemanja.bio=Old draft.': 'superseded',
      'nemanja.bio=Draft A.': 'pending',
      'nemanja.bio=Draft B.': 'pending',
    });
  });

  it('wikidata field suggestions never supersede', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'life', 'c. 1113–1199', 'wikidata'),
      field('nemanja', 'bio', 'Llm draft.'),
    ]);

    await saveSuggestions(repository, RUN_2, [
      field('nemanja', 'life', '1113–1199', 'wikidata'),
      field('nemanja', 'bio', 'Llm draft.', 'wikidata'),
    ]);

    expect(statuses(repository)).toEqual({
      'nemanja.life=c. 1113–1199': 'pending',
      'nemanja.life=1113–1199': 'pending',
      'nemanja.bio=Llm draft.': 'pending',
    });
  });

  it('item suggestions are stored and never supersede, and a duplicate in the batch is inserted once', async () => {
    const repository = new InMemorySuggestionRepository();
    const proposal = { field: 'facts', item: 'Founded Studenica' } as const;
    const fact: NewSuggestion = {
      kind: 'item',
      origin: 'llm',
      entityType: 'people',
      entityId: 'nemanja',
      proposal,
      sourceUrl: 'https://history.example/page',
      evidence: 'he founded Studenica',
      fingerprint: itemFingerprint('nemanja', proposal),
    };
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'Draft.'),
    ]);

    const created = await saveSuggestions(repository, RUN_2, [fact, fact]);

    expect(created).toBe(1);
    expect(repository.all().map((r) => [r.kind, r.status])).toEqual([
      ['field', 'pending'],
      ['item', 'pending'],
    ]);
  });

  it('A superseded by B, then A proposed again: A is pending again and B superseded', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [field('nemanja', 'bio', 'A.')]);
    await saveSuggestions(repository, RUN_2, [field('nemanja', 'bio', 'B.')]);

    const created = await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'A.'),
    ]);

    expect(created).toBe(0);
    expect(statuses(repository)).toEqual({
      'nemanja.bio=A.': 'pending',
      'nemanja.bio=B.': 'superseded',
    });
    const a = repository
      .all()
      .find((r) => r.kind === 'field' && r.proposal.proposed === 'A.');
    expect(a).toMatchObject({ decidedAt: null, decidedBy: null });
  });

  it('never revives a suggestion that went stale on accept (superseded with the admin as decidedBy)', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [field('nemanja', 'bio', 'A.')]);
    const [a] = repository.all();
    await repository.claim(a.id, 'admin@example.com');
    await repository.unclaim(a.id, 'superseded');

    await saveSuggestions(repository, RUN_2, [field('nemanja', 'bio', 'A.')]);

    expect(await repository.findById(a.id)).toMatchObject({
      status: 'superseded',
      decidedBy: 'admin@example.com',
    });
  });

  it('never revives or supersedes wikidata rows, nor rejected ones', async () => {
    const repository = new InMemorySuggestionRepository();
    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'Wikidata pending.', 'wikidata'),
      field('nemanja', 'bio', 'Rejected draft.'),
    ]);
    const rejected = repository
      .all()
      .find(
        (r) => r.kind === 'field' && r.proposal.proposed === 'Rejected draft.',
      );
    await repository.decide(rejected!.id, 'rejected', 'admin@example.com');
    // A wikidata row that some older path left superseded with no decidedBy.
    await repository.insertMany(RUN_1, [
      field('nemanja', 'bio', 'Wikidata old.', 'wikidata'),
    ]);
    const old = repository
      .all()
      .find(
        (r) => r.kind === 'field' && r.proposal.proposed === 'Wikidata old.',
      );
    repository.rows.set(old!.id, { ...old!, status: 'superseded' });

    await saveSuggestions(repository, RUN_2, [
      field('nemanja', 'bio', 'New draft.'),
      field('nemanja', 'bio', 'Rejected draft.'),
      {
        ...field('nemanja', 'bio', 'Wikidata old.'),
        fingerprint: old!.fingerprint,
      },
    ]);

    expect(statuses(repository)).toEqual({
      'nemanja.bio=Wikidata pending.': 'pending',
      'nemanja.bio=Wikidata old.': 'superseded',
      'nemanja.bio=Rejected draft.': 'rejected',
      'nemanja.bio=New draft.': 'pending',
    });
  });

  it('runs revive, supersede and insert through one saveBatch call (one transaction)', async () => {
    const repository = new InMemorySuggestionRepository();
    const saveBatch = vi.spyOn(repository, 'saveBatch');
    const insertMany = vi.spyOn(repository, 'insertMany');

    await saveSuggestions(repository, RUN_1, [
      field('nemanja', 'bio', 'A.'),
      field('nemanja', 'title', 'T.'),
      field('nemanja', 'life', 'L.', 'wikidata'),
    ]);

    expect(saveBatch).toHaveBeenCalledTimes(1);
    const [, items, slots] = saveBatch.mock.calls[0];
    expect(items).toHaveLength(3);
    expect(slots.map((s) => s.field).sort()).toEqual(['bio', 'title']);
    // The fake's saveBatch inserts through insertMany; nothing else calls it.
    expect(insertMany).toHaveBeenCalledTimes(1);
  });

  it('an empty batch does nothing', async () => {
    const repository = new InMemorySuggestionRepository();
    expect(await saveSuggestions(repository, RUN_1, [])).toBe(0);
  });
});
