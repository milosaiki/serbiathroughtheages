import type { Suggestion as SuggestionRow } from '../../../../generated/prisma/client.js';
import { toSuggestion } from './wiki-sync.mappers.js';

function row(kind: string, proposal: SuggestionRow['proposal']): SuggestionRow {
  return {
    id: '9b2f6a64-0000-4000-8000-000000000001',
    runId: '9b2f6a64-0000-4000-8000-000000000002',
    kind,
    status: 'pending',
    origin: 'llm',
    entityType: 'people',
    entityId: 'nemanja',
    proposal,
    sourceUrl: 'https://history.example/page',
    evidence: 'a short quote',
    fingerprint: 'f',
    createdAt: new Date('2026-11-15T10:00:00.000Z'),
    decidedAt: null,
    decidedBy: null,
  };
}

describe('toSuggestion', () => {
  it('maps item rows (facts and relations) to the contract type', () => {
    expect(
      toSuggestion(row('item', { field: 'facts', item: 'Founded Studenica' })),
    ).toMatchObject({
      kind: 'item',
      entityType: 'people',
      entityId: 'nemanja',
      proposal: { field: 'facts', item: 'Founded Studenica' },
      createdAt: '2026-11-15T10:00:00.000Z',
    });
    expect(
      toSuggestion(
        row('item', {
          field: 'relations',
          item: { label: 'Sons', values: ['sava', 'Vukan'] },
        }),
      ).proposal,
    ).toEqual({
      field: 'relations',
      item: { label: 'Sons', values: ['sava', 'Vukan'] },
    });
  });

  it('fails loudly on a malformed item proposal', () => {
    for (const proposal of [
      null,
      [],
      { field: 'facts', item: '' },
      { field: 'facts', item: 42 },
      { field: 'bio', item: 'x' },
      { field: 'relations', item: 'Sons' },
      { field: 'relations', item: { label: 'Sons', values: [] } },
      { field: 'relations', item: { label: 'Sons', values: [1] } },
      { field: 'relations', item: { label: '', values: ['sava'] } },
    ]) {
      expect(
        () => toSuggestion(row('item', proposal)),
        JSON.stringify(proposal),
      ).toThrow(/malformed item proposal/);
    }
  });

  it('leaves the other kinds as stored', () => {
    const proposal = { field: 'bio', current: 'Old.', proposed: 'New.' };
    expect(toSuggestion(row('field', proposal)).proposal).toEqual(proposal);
  });
});
