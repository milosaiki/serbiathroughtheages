import { Injectable } from '@nestjs/common';
import {
  battleColumns,
  cityColumns,
  dynastyColumns,
  eraColumns,
  ORDER,
  personColumns,
  placeColumns,
  reignColumns,
  toBattle,
  toCity,
  toDynasty,
  toEra,
  toPerson,
  toPlace,
  toReign,
} from '../../../shared/prisma/content.mappers.js';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';
import { ContentRepository } from '../domain/content.repository.js';
import type {
  Entity,
  ReferenceTarget,
  Resource,
} from '../domain/content.types.js';

type Table<R extends Resource> = {
  list(): Promise<Entity<R>[]>;
  find(id: string): Promise<Entity<R> | null>;
  create(entity: Entity<R>): Promise<Entity<R>>;
  update(entity: Entity<R>): Promise<Entity<R>>;
  remove(id: string): Promise<void>;
};

type IdRow = { id: string };
const ID_ONLY = { id: true } as const;

function ids(rows: readonly IdRow[]): Set<string> {
  return new Set(rows.map((row) => row.id));
}

/** ADAPTER: ContentRepository over Prisma. One explicit table adapter per model, no dynamic delegates. */
@Injectable()
export class PrismaContentRepository extends ContentRepository {
  private readonly tables: { [R in Resource]: Table<R> };

  constructor(private readonly db: PrismaService) {
    super();
    this.tables = {
      eras: {
        list: async () =>
          (await db.era.findMany({ orderBy: ORDER.eras })).map(toEra),
        find: async (id) => {
          const row = await db.era.findUnique({ where: { id } });
          return row ? toEra(row) : null;
        },
        create: async (e) =>
          toEra(await db.era.create({ data: { id: e.id, ...eraColumns(e) } })),
        update: async (e) =>
          toEra(
            await db.era.update({ where: { id: e.id }, data: eraColumns(e) }),
          ),
        remove: async (id) => {
          await db.era.delete({ where: { id } });
        },
      },
      people: {
        list: async () =>
          (await db.person.findMany({ orderBy: ORDER.people })).map(toPerson),
        find: async (id) => {
          const row = await db.person.findUnique({ where: { id } });
          return row ? toPerson(row) : null;
        },
        create: async (p) =>
          toPerson(
            await db.person.create({ data: { id: p.id, ...personColumns(p) } }),
          ),
        update: async (p) =>
          toPerson(
            await db.person.update({
              where: { id: p.id },
              data: personColumns(p),
            }),
          ),
        remove: async (id) => {
          await db.person.delete({ where: { id } });
        },
      },
      battles: {
        list: async () =>
          (await db.battle.findMany({ orderBy: ORDER.battles })).map(toBattle),
        find: async (id) => {
          const row = await db.battle.findUnique({ where: { id } });
          return row ? toBattle(row) : null;
        },
        create: async (b) =>
          toBattle(
            await db.battle.create({ data: { id: b.id, ...battleColumns(b) } }),
          ),
        update: async (b) =>
          toBattle(
            await db.battle.update({
              where: { id: b.id },
              data: battleColumns(b),
            }),
          ),
        remove: async (id) => {
          await db.battle.delete({ where: { id } });
        },
      },
      reigns: {
        list: async () =>
          (await db.reign.findMany({ orderBy: ORDER.reigns })).map(toReign),
        find: async (id) => {
          const row = await db.reign.findUnique({ where: { id } });
          return row ? toReign(row) : null;
        },
        create: async (r) =>
          toReign(
            await db.reign.create({ data: { id: r.id, ...reignColumns(r) } }),
          ),
        update: async (r) =>
          toReign(
            await db.reign.update({
              where: { id: r.id },
              data: reignColumns(r),
            }),
          ),
        remove: async (id) => {
          await db.reign.delete({ where: { id } });
        },
      },
      dynasties: {
        list: async () =>
          (await db.dynasty.findMany({ orderBy: ORDER.dynasties })).map(
            toDynasty,
          ),
        find: async (id) => {
          const row = await db.dynasty.findUnique({ where: { id } });
          return row ? toDynasty(row) : null;
        },
        create: async (d) =>
          toDynasty(
            await db.dynasty.create({
              data: { id: d.id, ...dynastyColumns(d) },
            }),
          ),
        update: async (d) =>
          toDynasty(
            await db.dynasty.update({
              where: { id: d.id },
              data: dynastyColumns(d),
            }),
          ),
        remove: async (id) => {
          await db.dynasty.delete({ where: { id } });
        },
      },
      cities: {
        list: async () =>
          (await db.city.findMany({ orderBy: ORDER.cities })).map(toCity),
        find: async (id) => {
          const row = await db.city.findUnique({ where: { id } });
          return row ? toCity(row) : null;
        },
        create: async (c) =>
          toCity(
            await db.city.create({ data: { id: c.id, ...cityColumns(c) } }),
          ),
        update: async (c) =>
          toCity(
            await db.city.update({ where: { id: c.id }, data: cityColumns(c) }),
          ),
        remove: async (id) => {
          await db.city.delete({ where: { id } });
        },
      },
      places: {
        list: async () =>
          (await db.place.findMany({ orderBy: ORDER.places })).map(toPlace),
        find: async (id) => {
          const row = await db.place.findUnique({ where: { id } });
          return row ? toPlace(row) : null;
        },
        create: async (p) =>
          toPlace(
            await db.place.create({ data: { id: p.id, ...placeColumns(p) } }),
          ),
        update: async (p) =>
          toPlace(
            await db.place.update({
              where: { id: p.id },
              data: placeColumns(p),
            }),
          ),
        remove: async (id) => {
          await db.place.delete({ where: { id } });
        },
      },
    };
  }

  list<R extends Resource>(resource: R): Promise<Entity<R>[]> {
    return this.table(resource).list();
  }

  findById<R extends Resource>(
    resource: R,
    id: string,
  ): Promise<Entity<R> | null> {
    return this.table(resource).find(id);
  }

  async existingIds(
    resource: ReferenceTarget,
    wanted: readonly string[],
  ): Promise<Set<string>> {
    const where = { id: { in: [...wanted] } };
    switch (resource) {
      case 'eras':
        return ids(await this.db.era.findMany({ where, select: ID_ONLY }));
      case 'people':
        return ids(await this.db.person.findMany({ where, select: ID_ONLY }));
      case 'cities':
        return ids(await this.db.city.findMany({ where, select: ID_ONLY }));
    }
  }

  create<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>> {
    return this.table(resource).create(entity);
  }

  update<R extends Resource>(
    resource: R,
    entity: Entity<R>,
  ): Promise<Entity<R>> {
    return this.table(resource).update(entity);
  }

  delete(resource: Resource, id: string): Promise<void> {
    return this.table(resource).remove(id);
  }

  private table<R extends Resource>(resource: R): Table<R> {
    return this.tables[resource];
  }
}
