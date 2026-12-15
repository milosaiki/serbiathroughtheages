import type { ItemProposal, Suggestion } from '@srb/contracts';
import { syncHarness } from '../../../../test/support/wiki-sync-harness.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors/domain-errors.js';
import {
  createFingerprint,
  eventFingerprint,
  fieldFingerprint,
  itemFingerprint,
  linkFingerprint,
} from '../domain/fingerprint.js';
import type { NewSuggestion } from '../domain/suggestion.js';
import { StaleSuggestionError } from '../domain/wiki-sync.errors.js';

const ADMIN = 'admin@example.com';

async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

async function setup(item: NewSuggestion) {
  const h = syncHarness();
  const run = await h.runs.create({
    trigger: 'manual',
    triggeredBy: ADMIN,
    llmEnabled: false,
    scope: null,
  });
  await h.suggestions.insertMany(run.id, [item]);
  const [stored] = h.suggestions.all();
  return { ...h, id: stored.id };
}

const coordinates: NewSuggestion = {
  kind: 'field',
  origin: 'wikidata',
  entityType: 'cities',
  entityId: 'belgrade',
  proposal: {
    field: 'coordinates',
    current: { lon: 20.46, lat: 44.82 },
    proposed: { lon: 20.4489, lat: 44.8206 },
  },
  sourceUrl: 'https://www.wikidata.org/wiki/Q3711',
  evidence: null,
  fingerprint: fieldFingerprint(
    'cities',
    'belgrade',
    'coordinates',
    { lon: 20.46, lat: 44.82 },
    { lon: 20.4489, lat: 44.8206 },
  ),
};

describe('AcceptSuggestionUseCase (through the real content use cases)', () => {
  it('field: updates the entity, notifies, and marks the suggestion accepted', async () => {
    const h = await setup(coordinates);

    const decision = await h.accept.execute(h.id, undefined, ADMIN);

    expect(decision.entityId).toBe('belgrade');
    expect(decision.suggestion).toMatchObject({
      status: 'accepted',
      decidedBy: ADMIN,
    });
    expect(await h.content.findById('cities', 'belgrade')).toMatchObject({
      lon: 20.4489,
      lat: 44.8206,
    });
    expect(h.notifier.changes).toEqual([
      { resource: 'cities', id: 'belgrade', action: 'updated' },
    ]);
  });

  it('field: 409 stale (code suggestion_stale) when the current value changed; the suggestion is superseded', async () => {
    const h = await setup(coordinates);
    const city = await h.content.findById('cities', 'belgrade');
    await h.content.update('cities', { ...city!, lon: 20.5 });

    const error = await caught(h.accept.execute(h.id, undefined, ADMIN));

    expect(error).toBeInstanceOf(StaleSuggestionError);
    expect((error as ConflictError).code).toBe('suggestion_stale');
    expect((await h.suggestions.findById(h.id))?.status).toBe('superseded');
    expect(h.notifier.changes).toEqual([]);
  });

  it('409 not pending (code suggestion_not_pending) on a decided suggestion', async () => {
    const h = await setup(coordinates);
    await h.reject.execute(h.id, ADMIN);

    const accept = await caught(h.accept.execute(h.id, undefined, ADMIN));
    const reject = await caught(h.reject.execute(h.id, ADMIN));

    expect((accept as ConflictError).code).toBe('suggestion_not_pending');
    expect((reject as ConflictError).code).toBe('suggestion_not_pending');
  });

  it('404 for an unknown suggestion', async () => {
    const h = syncHarness();
    await expect(
      h.accept.execute(
        '9b2f6a64-0000-4000-8000-000000000000',
        undefined,
        ADMIN,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('field: battle year goes through validation', async () => {
    const h = await setup({
      ...coordinates,
      entityType: 'battles',
      entityId: 'pantino',
      proposal: { field: 'year', current: 1168, proposed: 1169 },
      fingerprint: fieldFingerprint('battles', 'pantino', 'year', 1168, 1169),
    });
    await h.accept.execute(h.id, undefined, ADMIN);
    expect((await h.content.findById('battles', 'pantino'))?.year).toBe(1169);
  });

  it('link: stores an accepted link and supersedes the other link suggestions', async () => {
    const h = syncHarness();
    const run = await h.runs.create({
      trigger: 'manual',
      triggeredBy: ADMIN,
      llmEnabled: false,
      scope: null,
    });
    const link = (title: string): NewSuggestion => ({
      kind: 'link',
      origin: 'wikidata',
      entityType: 'places',
      entityId: 'studenica',
      proposal: {
        wikipediaTitle: title,
        wikidataId: 'Q7',
        url: `https://en.wikipedia.org/wiki/${title}`,
      },
      sourceUrl: `https://en.wikipedia.org/wiki/${title}`,
      evidence: null,
      fingerprint: linkFingerprint('places', 'studenica', title),
    });
    await h.suggestions.insertMany(run.id, [
      link('Studenica Monastery'),
      link('Studenica'),
    ]);
    const [first, second] = h.suggestions.all();

    await h.accept.execute(first.id, {}, ADMIN);

    expect(
      await h.links.find({ entityType: 'places', entityId: 'studenica' }),
    ).toMatchObject({
      wikipediaTitle: 'Studenica Monastery',
      method: 'accepted',
      wikidataId: 'Q7',
    });
    expect((await h.suggestions.findById(second.id))?.status).toBe(
      'superseded',
    );
  });

  it('link: stale when the record was linked to another page meanwhile', async () => {
    const h = await setup({
      kind: 'link',
      origin: 'wikidata',
      entityType: 'places',
      entityId: 'studenica',
      proposal: {
        wikipediaTitle: 'Studenica Monastery',
        wikidataId: 'Q7',
        url: 'https://en.wikipedia.org/wiki/Studenica_Monastery',
      },
      sourceUrl: 'https://en.wikipedia.org/wiki/Studenica_Monastery',
      evidence: null,
      fingerprint: linkFingerprint(
        'places',
        'studenica',
        'Studenica Monastery',
      ),
    });
    await h.links.save({
      entityType: 'places',
      entityId: 'studenica',
      wikipediaTitle: 'Studenica',
      wikidataId: null,
      method: 'admin',
      lastSyncedAt: null,
    });

    await expect(
      h.accept.execute(h.id, undefined, ADMIN),
    ).rejects.toBeInstanceOf(StaleSuggestionError);
  });

  const event: NewSuggestion = {
    kind: 'event',
    origin: 'llm',
    entityType: 'eras',
    entityId: 'raska',
    proposal: {
      eraId: 'raska',
      event: { year: '1190', text: 'Byzantium defeats Nemanja at the Morava.' },
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/History_of_Serbia#Middle_Ages',
    evidence: 'In 1190 the Byzantine army defeated Nemanja',
    fingerprint: eventFingerprint(
      'raska',
      '1190',
      'In 1190 the Byzantine army defeated Nemanja',
    ),
  };

  it('event: appends the event to the era in year order', async () => {
    const h = await setup(event);
    await h.accept.execute(h.id, undefined, ADMIN);
    expect((await h.content.findById('eras', 'raska'))?.events).toEqual([
      { year: '1166', text: 'Nemanja takes power' },
      { year: '1190', text: 'Byzantium defeats Nemanja at the Morava.' },
    ]);
    expect(h.notifier.changes).toEqual([
      { resource: 'eras', id: 'raska', action: 'updated' },
    ]);
  });

  it('event: stale when the era already has it', async () => {
    const h = await setup({
      ...event,
      proposal: {
        eraId: 'raska',
        event: { year: '1166', text: 'Nemanja takes power' },
      },
    });
    await expect(
      h.accept.execute(h.id, undefined, ADMIN),
    ).rejects.toBeInstanceOf(StaleSuggestionError);
  });

  const create: NewSuggestion = {
    kind: 'create',
    origin: 'llm',
    entityType: 'battles',
    entityId: null,
    proposal: {
      resource: 'battles',
      draft: { id: 'morava1190', name: 'Battle of the Morava', year: 1190 },
      wikipediaTitle: 'Battle of the Morava',
    },
    sourceUrl: 'https://en.wikipedia.org/wiki/Battle_of_the_Morava',
    evidence: null,
    fingerprint: createFingerprint('battles', 'Battle of the Morava'),
  };

  const battle = {
    id: 'morava1190',
    eraId: 'raska',
    year: 1190,
    dateLabel: '1190',
    name: 'Battle of the Morava',
    place: 'Morava',
    lon: 21.95,
    lat: 43.6,
    participants: ['nemanja'],
    notUnderRule: false,
    tone: 'loss',
    result: 'Defeat',
    serbianSide: 'Nemanja',
    opponent: 'Byzantium',
    summary: 'Isaac II defeats Nemanja.',
    background: null,
    course: null,
    aftermath: null,
    facts: [],
  };

  it('create: validates the completed payload, creates through the content use case and links the page', async () => {
    const h = await setup(create);

    const decision = await h.accept.execute(h.id, battle, ADMIN);

    expect(decision.entityId).toBe('morava1190');
    expect(
      (decision.suggestion as Extract<Suggestion, { kind: 'create' }>).status,
    ).toBe('accepted');
    expect(await h.content.findById('battles', 'morava1190')).toMatchObject({
      name: 'Battle of the Morava',
    });
    expect(
      await h.links.find({ entityType: 'battles', entityId: 'morava1190' }),
    ).toMatchObject({
      wikipediaTitle: 'Battle of the Morava',
      method: 'accepted',
    });
    expect(h.notifier.changes).toEqual([
      { resource: 'battles', id: 'morava1190', action: 'created' },
    ]);
  });

  it('create: 400 with issues under payload. for schema and reference failures', async () => {
    const h = await setup(create);

    const missing = (await caught(
      h.accept.execute(h.id, undefined, ADMIN),
    )) as ValidationError;
    const schema = (await caught(
      h.accept.execute(h.id, { ...battle, tone: 'draw' }, ADMIN),
    )) as ValidationError;
    const refs = (await caught(
      h.accept.execute(h.id, { ...battle, participants: ['nobody'] }, ADMIN),
    )) as ValidationError;

    expect(missing.issues).toEqual([
      { path: 'payload', message: expect.any(String) },
    ]);
    expect(schema).toBeInstanceOf(ValidationError);
    expect(schema.issues.map((i) => i.path)).toEqual(['payload.tone']);
    expect(refs.issues).toEqual([
      { path: 'payload.participants.0', message: 'Unknown person "nobody"' },
    ]);
    expect((await h.suggestions.findById(h.id))?.status).toBe('pending');
  });

  it('create: 409 id_taken when the id exists', async () => {
    const h = await setup(create);
    const error = await caught(
      h.accept.execute(h.id, { ...battle, id: 'pantino' }, ADMIN),
    );
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).code).toBe('id_taken');
  });
});

function textField(
  entityType: 'people' | 'eras' | 'dynasties',
  entityId: string,
  field: string,
  current: unknown,
  proposed: unknown,
): NewSuggestion {
  return {
    kind: 'field',
    origin: 'llm',
    entityType,
    entityId,
    proposal: { field, current, proposed },
    sourceUrl: 'https://history.example/page',
    evidence: 'a short verbatim quote',
    fingerprint: fieldFingerprint(
      entityType,
      entityId,
      field,
      current,
      proposed,
    ),
  };
}

function item(entityId: string, proposal: ItemProposal): NewSuggestion {
  return {
    kind: 'item',
    origin: 'llm',
    entityType: 'people',
    entityId,
    proposal,
    sourceUrl: 'https://history.example/page',
    evidence: 'a short verbatim quote',
    fingerprint: itemFingerprint(entityId, proposal),
  };
}

describe('AcceptSuggestionUseCase: text fields and items', () => {
  it('field (llm): replaces a person bio through the content update', async () => {
    const h = await setup(
      textField(
        'people',
        'nemanja',
        'bio',
        'Founder of the dynasty.',
        'Founded the Nemanjić dynasty in 1166.',
      ),
    );

    const decision = await h.accept.execute(h.id, undefined, ADMIN);

    expect(decision.entityId).toBe('nemanja');
    expect((await h.content.findById('people', 'nemanja'))?.bio).toBe(
      'Founded the Nemanjić dynasty in 1166.',
    );
    expect(h.notifier.changes).toEqual([
      { resource: 'people', id: 'nemanja', action: 'updated' },
    ]);
  });

  it('field (llm): 409 suggestion_stale when the bio changed meanwhile; superseded, nothing written', async () => {
    const h = await setup(
      textField(
        'people',
        'nemanja',
        'bio',
        'Founder of the dynasty.',
        'Founded the dynasty.',
      ),
    );
    const nemanja = await h.content.findById('people', 'nemanja');
    await h.content.update('people', { ...nemanja!, bio: 'Edited by hand.' });

    const error = await caught(h.accept.execute(h.id, undefined, ADMIN));

    expect(error).toBeInstanceOf(StaleSuggestionError);
    expect((error as ConflictError).code).toBe('suggestion_stale');
    expect((await h.suggestions.findById(h.id))?.status).toBe('superseded');
    expect((await h.content.findById('people', 'nemanja'))?.bio).toBe(
      'Edited by hand.',
    );
    expect(h.notifier.changes).toEqual([]);
  });

  it('field (llm): reignRanges are compared as arrays and validated', async () => {
    const h = await setup(
      textField(
        'people',
        'nemanja',
        'reignRanges',
        [[1166, 1196]],
        [
          [1166, 1196],
          [1198, 1199],
        ],
      ),
    );
    await h.accept.execute(h.id, undefined, ADMIN);
    expect(
      (await h.content.findById('people', 'nemanja'))?.reignRanges,
    ).toEqual([
      [1166, 1196],
      [1198, 1199],
    ]);

    const bad = await setup(
      textField(
        'people',
        'nemanja',
        'reignRanges',
        [[1166, 1196]],
        [[1300, 1200]],
      ),
    );
    const error = (await caught(
      bad.accept.execute(bad.id, undefined, ADMIN),
    )) as ValidationError;
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.issues.map((i) => i.path)).toEqual(['proposal.proposed']);
    expect((await bad.suggestions.findById(bad.id))?.status).toBe('pending');
  });

  it('field (llm): era summary', async () => {
    const h = await setup(
      textField(
        'eras',
        'raska',
        'summary',
        'Nemanja unites the Serbian lands.',
        'Raška becomes the core of the Serbian state.',
      ),
    );
    const decision = await h.accept.execute(h.id, undefined, ADMIN);
    expect(decision.entityId).toBe('raska');
    expect((await h.content.findById('eras', 'raska'))?.summary).toBe(
      'Raška becomes the core of the Serbian state.',
    );
    expect(h.notifier.changes).toEqual([
      { resource: 'eras', id: 'raska', action: 'updated' },
    ]);
  });

  it('field (llm): dynasty note', async () => {
    const h = await setup(
      textField(
        'dynasties',
        'nemanjic',
        'note',
        'Main line',
        'The main Nemanjić line, 1166–1371.',
      ),
    );
    // The shared fixture's root generation has from: "", which the update schema rejects.
    const dynasty = await h.content.findById('dynasties', 'nemanjic');
    await h.content.update('dynasties', {
      ...dynasty!,
      generations: [[{ from: 'Zavida', people: ['nemanja'] }]],
    });
    await h.accept.execute(h.id, undefined, ADMIN);
    expect(await h.content.findById('dynasties', 'nemanjic')).toMatchObject({
      note: 'The main Nemanjić line, 1166–1371.',
      span: '1166–1371',
    });
    expect(h.notifier.changes).toEqual([
      { resource: 'dynasties', id: 'nemanjic', action: 'updated' },
    ]);
  });

  it('item: appends a fact through the content update', async () => {
    const h = await setup(
      item('nemanja', { field: 'facts', item: 'Founded Studenica' }),
    );

    const decision = await h.accept.execute(h.id, undefined, ADMIN);

    expect(decision).toMatchObject({
      entityId: 'nemanja',
      suggestion: { kind: 'item', status: 'accepted', decidedBy: ADMIN },
    });
    expect((await h.content.findById('people', 'nemanja'))?.facts).toEqual([
      'Became a monk',
      'Founded Studenica',
    ]);
    expect(h.notifier.changes).toEqual([
      { resource: 'people', id: 'nemanja', action: 'updated' },
    ]);
  });

  it('item: a fact already there (any case or spacing) is accepted without a write', async () => {
    const h = await setup(
      item('nemanja', { field: 'facts', item: ' became  A monk' }),
    );

    const decision = await h.accept.execute(h.id, undefined, ADMIN);

    expect(decision.entityId).toBe('nemanja');
    expect(decision.suggestion.status).toBe('accepted');
    expect((await h.content.findById('people', 'nemanja'))?.facts).toEqual([
      'Became a monk',
    ]);
    expect(h.notifier.changes).toEqual([]);
  });

  it('item: merges relation values into the same-label relation', async () => {
    const h = await setup(
      item('nemanja', {
        field: 'relations',
        item: { label: 'sons', values: ['sava', 'Vukan'] },
      }),
    );
    await h.accept.execute(h.id, undefined, ADMIN);
    expect((await h.content.findById('people', 'nemanja'))?.relations).toEqual([
      { label: 'Sons', values: ['sava', 'Vukan'] },
    ]);
  });

  it('item: appends a relation with a new label', async () => {
    const h = await setup(
      item('nemanja', {
        field: 'relations',
        item: { label: 'Spouse', values: ['Anastasia'] },
      }),
    );
    await h.accept.execute(h.id, undefined, ADMIN);
    expect((await h.content.findById('people', 'nemanja'))?.relations).toEqual([
      { label: 'Sons', values: ['sava'] },
      { label: 'Spouse', values: ['Anastasia'] },
    ]);
  });

  it('item: 404 when the person no longer exists; the suggestion stays pending', async () => {
    const h = await setup(item('nobody', { field: 'facts', item: 'x' }));
    await expect(
      h.accept.execute(h.id, undefined, ADMIN),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect((await h.suggestions.findById(h.id))?.status).toBe('pending');
  });
});

describe('AcceptSuggestionUseCase: claim first, then write', () => {
  const bio = textField(
    'people',
    'nemanja',
    'bio',
    'Founder of the dynasty.',
    'Founded the Nemanjić dynasty in 1166.',
  );

  it('two concurrent accepts of one suggestion: one wins, the other is 409 not pending, one write', async () => {
    const h = await setup(bio);

    const [a, b] = await Promise.allSettled([
      h.accept.execute(h.id, undefined, ADMIN),
      h.accept.execute(h.id, undefined, 'other@example.com'),
    ]);

    expect(a.status).toBe('fulfilled');
    expect(b.status).toBe('rejected');
    expect(b.status === 'rejected' && (b.reason as ConflictError).code).toBe(
      'suggestion_not_pending',
    );
    expect(h.notifier.changes).toEqual([
      { resource: 'people', id: 'nemanja', action: 'updated' },
    ]);
    expect(await h.suggestions.findById(h.id)).toMatchObject({
      status: 'accepted',
      decidedBy: ADMIN,
    });
  });

  it('a failed write puts the claim back to pending, with decidedAt/decidedBy cleared', async () => {
    const h = await setup(bio);
    const update = vi
      .spyOn(h.content, 'update')
      .mockRejectedValueOnce(new Error('connection reset'));

    await expect(h.accept.execute(h.id, undefined, ADMIN)).rejects.toThrow(
      'connection reset',
    );

    expect(update).toHaveBeenCalledTimes(1);
    expect(await h.suggestions.findById(h.id)).toMatchObject({
      status: 'pending',
      decidedAt: null,
      decidedBy: null,
    });
    // ...so it can be accepted again.
    await h.accept.execute(h.id, undefined, ADMIN);
    expect((await h.content.findById('people', 'nemanja'))?.bio).toBe(
      'Founded the Nemanjić dynasty in 1166.',
    );
  });

  it('a validation failure (400) also leaves it pending', async () => {
    const h = await setup(
      textField('people', 'nemanja', 'bio', 'Founder of the dynasty.', '   '),
    );
    await expect(
      h.accept.execute(h.id, undefined, ADMIN),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await h.suggestions.findById(h.id)).toMatchObject({
      status: 'pending',
      decidedAt: null,
      decidedBy: null,
    });
  });

  it('stale: the claim becomes superseded and keeps the admin (so a re-run never revives it)', async () => {
    const h = await setup(bio);
    const nemanja = await h.content.findById('people', 'nemanja');
    await h.content.update('people', { ...nemanja!, bio: 'Edited by hand.' });

    await expect(
      h.accept.execute(h.id, undefined, ADMIN),
    ).rejects.toBeInstanceOf(StaleSuggestionError);

    expect(await h.suggestions.findById(h.id)).toMatchObject({
      status: 'superseded',
      decidedBy: ADMIN,
    });
  });

  it('parallel accepts of two fields of one person both land (per-record write lock)', async () => {
    const h = syncHarness();
    const run = await h.runs.create({
      trigger: 'manual',
      triggeredBy: ADMIN,
      llmEnabled: true,
      scope: null,
    });
    await h.suggestions.insertMany(run.id, [
      bio,
      textField(
        'people',
        'nemanja',
        'title',
        (await h.content.findById('people', 'nemanja'))!.title,
        'Grand Župan of Serbia',
      ),
    ]);
    const [first, second] = h.suggestions.all();

    await Promise.all([
      h.accept.execute(first.id, undefined, ADMIN),
      h.accept.execute(second.id, undefined, ADMIN),
    ]);

    expect(await h.content.findById('people', 'nemanja')).toMatchObject({
      bio: 'Founded the Nemanjić dynasty in 1166.',
      title: 'Grand Župan of Serbia',
    });
    expect(h.entityLocks.acquired).toEqual([
      'people:nemanja',
      'people:nemanja',
    ]);
  });

  it('event accepts lock the era they write', async () => {
    const h = await setup({
      kind: 'event',
      origin: 'llm',
      entityType: 'eras',
      entityId: 'raska',
      proposal: {
        eraId: 'raska',
        event: { year: '1190', text: 'Byzantium defeats Nemanja.' },
      },
      sourceUrl: 'https://history.example/page',
      evidence: 'a short verbatim quote',
      fingerprint: eventFingerprint('raska', '1190', 'a short verbatim quote'),
    });
    await h.accept.execute(h.id, undefined, ADMIN);
    expect(h.entityLocks.acquired).toEqual(['eras:raska']);
  });
});
