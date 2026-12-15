import type { BattleCreate, CityCreate, ReignCreate } from '@srb/contracts';
import { REIGN_ID, sampleAtlas } from '../../../../test/support/fixtures.js';
import {
  InMemoryContentRepository,
  RecordingDeletionHook,
  RecordingNotifier,
} from '../../../../test/support/fakes.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors/domain-errors.js';
import { CreateContentUseCase } from './create-content.use-case.js';
import { DeleteContentUseCase } from './delete-content.use-case.js';
import { GetContentUseCase } from './get-content.use-case.js';
import { ListContentUseCase } from './list-content.use-case.js';
import { ReferenceIntegrity } from './reference-integrity.js';
import { UpdateContentUseCase } from './update-content.use-case.js';

function setup() {
  const repository = new InMemoryContentRepository(sampleAtlas());
  const notifier = new RecordingNotifier();
  const integrity = new ReferenceIntegrity(repository);
  const deletionHook = new RecordingDeletionHook();
  return {
    repository,
    notifier,
    deletionHook,
    list: new ListContentUseCase(repository),
    get: new GetContentUseCase(repository),
    create: new CreateContentUseCase(repository, integrity, notifier),
    update: new UpdateContentUseCase(repository, integrity, notifier),
    remove: new DeleteContentUseCase(
      repository,
      integrity,
      notifier,
      deletionHook,
    ),
  };
}

const battle: BattleCreate = {
  id: 'morava',
  eraId: 'raska',
  year: 1190,
  dateLabel: '1190',
  name: 'Battle of the Morava',
  place: 'Morava',
  lon: null,
  lat: null,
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

async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

describe('content use cases', () => {
  describe('reference validation', () => {
    it('rejects unknown era and participants with dotted issue paths', async () => {
      const { create, notifier } = setup();
      const error = await caught(
        create.execute('battles', {
          ...battle,
          eraId: 'nowhere',
          participants: ['nemanja', 'ghost'],
        }),
      );

      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).issues).toEqual([
        { path: 'eraId', message: 'Unknown era "nowhere"' },
        { path: 'participants.1', message: 'Unknown person "ghost"' },
      ]);
      expect(notifier.changes).toEqual([]);
    });

    it('checks reign ruler and figures, and dynasty generations', async () => {
      const { create } = setup();
      const reign: ReignCreate = {
        ...sampleAtlas().reigns[0],
        sort: 5,
        rulerId: 'nobody',
        figures: ['sava', 'x'],
      };
      const reignError = await caught(create.execute('reigns', reign));
      expect(
        (reignError as ValidationError).issues.map((issue) => issue.path),
      ).toEqual(['rulerId', 'figures.1']);

      const dynasty = {
        ...sampleAtlas().dynasties[0],
        id: 'other-line',
        sort: 3,
      };
      dynasty.generations = [
        [{ from: '', people: ['nemanja'] }],
        [{ from: 'nemanja', people: ['sava', 'ghost'] }],
      ];
      const dynastyError = await caught(create.execute('dynasties', dynasty));
      expect((dynastyError as ValidationError).issues).toEqual([
        { path: 'generations.1.0.people.1', message: 'Unknown person "ghost"' },
      ]);
    });

    it('checks era capital on update', async () => {
      const { update } = setup();
      const { id: _id, ...era } = sampleAtlas().eras[0];
      const error = await caught(
        update.execute('eras', 'raska', { ...era, capital: 'atlantis' }),
      );
      expect((error as ValidationError).issues).toEqual([
        { path: 'capital', message: 'Unknown city "atlantis"' },
      ]);
    });
  });

  describe('writes', () => {
    it('creates, persists and notifies', async () => {
      const { create, get, notifier } = setup();
      const created = await create.execute('battles', battle);

      expect(created).toEqual(battle);
      expect(await get.execute('battles', 'morava')).toEqual(battle);
      expect(notifier.changes).toEqual([
        { resource: 'battles', id: 'morava', action: 'created' },
      ]);
    });

    it('generates a UUID for reigns', async () => {
      const { create } = setup();
      const { id: _id, ...reign } = sampleAtlas().reigns[0];
      const created = await create.execute('reigns', { ...reign, sort: 7 });
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.id).not.toBe(REIGN_ID);
    });

    it('rejects a duplicate id with 409 and does not notify', async () => {
      const { create, notifier } = setup();
      const city: CityCreate = { id: 'ras', name: 'Ras again', lon: 1, lat: 1 };
      await expect(create.execute('cities', city)).rejects.toBeInstanceOf(
        ConflictError,
      );
      await expect(create.execute('cities', city)).rejects.toMatchObject({
        code: 'id_taken',
      });
      expect(notifier.changes).toEqual([]);
    });

    it('updates as a full replace and notifies', async () => {
      const { update, notifier } = setup();
      const updated = await update.execute('cities', 'ras', {
        name: 'Stari Ras',
        lon: 20.4,
        lat: 43.1,
      });
      expect(updated).toEqual({
        id: 'ras',
        name: 'Stari Ras',
        lon: 20.4,
        lat: 43.1,
      });
      expect(notifier.changes).toEqual([
        { resource: 'cities', id: 'ras', action: 'updated' },
      ]);
    });

    it('lists in atlas order', async () => {
      const { list } = setup();
      const cities = await list.execute('cities');
      expect(cities.map((city) => city.id)).toEqual(['belgrade', 'ras']);
    });
  });

  describe('not found', () => {
    it('get, update and delete raise NotFoundError', async () => {
      const { get, update, remove, notifier } = setup();
      await expect(get.execute('people', 'nobody')).rejects.toThrow(
        new NotFoundError('Person "nobody" not found'),
      );
      await expect(
        update.execute('cities', 'nowhere', { name: 'X', lon: 0, lat: 0 }),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(remove.execute('places', 'nowhere')).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(notifier.changes).toEqual([]);
    });
  });

  describe('delete guards', () => {
    it('blocks deleting an era referenced by battles and reigns', async () => {
      const { remove, notifier } = setup();
      const error = await caught(remove.execute('eras', 'raska'));
      expect(error).toBeInstanceOf(ConflictError);
      expect((error as ConflictError).references).toEqual([
        'battles:pantino',
        `reigns:${REIGN_ID}`,
      ]);
      expect(notifier.changes).toEqual([]);
    });

    it('blocks deleting a person referenced by battles, reigns and dynasties', async () => {
      const { remove } = setup();
      const nemanja = (await caught(
        remove.execute('people', 'nemanja'),
      )) as ConflictError;
      expect(nemanja.references).toEqual([
        'battles:pantino',
        `reigns:${REIGN_ID}`,
        'dynasties:nemanjic',
      ]);

      // sava is only a reign figure and a dynasty member
      const sava = (await caught(
        remove.execute('people', 'sava'),
      )) as ConflictError;
      expect(sava.references).toEqual([
        `reigns:${REIGN_ID}`,
        'dynasties:nemanjic',
      ]);
    });

    it('blocks deleting a city that is an era capital', async () => {
      const { remove } = setup();
      const error = (await caught(
        remove.execute('cities', 'ras'),
      )) as ConflictError;
      expect(error.references).toEqual(['eras:raska']);
    });

    it('deletes an unreferenced entity, runs the deletion hook and notifies', async () => {
      const { remove, get, notifier, deletionHook } = setup();
      await remove.execute('cities', 'belgrade');
      await expect(get.execute('cities', 'belgrade')).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(notifier.changes).toEqual([
        { resource: 'cities', id: 'belgrade', action: 'deleted' },
      ]);
      expect(deletionHook.deleted).toEqual([
        { resource: 'cities', id: 'belgrade' },
      ]);
    });

    it('does not run the deletion hook when the delete is blocked', async () => {
      const { remove, deletionHook } = setup();
      await caught(remove.execute('cities', 'ras'));
      expect(deletionHook.deleted).toEqual([]);
    });
  });
});
