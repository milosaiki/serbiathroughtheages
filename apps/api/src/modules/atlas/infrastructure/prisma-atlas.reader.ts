import { Injectable } from '@nestjs/common';
import type { Atlas, MediaRole, SyncEntityType } from '@srb/contracts';
import {
  type Media as MediaRow,
  Prisma,
} from '../../../generated/prisma/client.js';
import {
  ORDER,
  toBattle,
  toCity,
  toDynasty,
  toEra,
  toPerson,
  toPlace,
  toReign,
} from '../../../shared/prisma/content.mappers.js';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';
import { AtlasReader } from '../application/atlas-reader.port.js';
import { type AtlasMediaRow, toAtlasImages } from '../domain/atlas-images.js';

/** entity_type and role are CHECK-constrained to the contract's values, so this narrowing is trusted. */
function toAtlasMediaRow(row: MediaRow): AtlasMediaRow {
  return {
    entityType: row.entityType as SyncEntityType,
    entityId: row.entityId,
    role: row.role as MediaRole,
    file: row.file,
    sourceUrl: row.sourceUrl,
    thumbUrl: row.thumbUrl,
    width: row.width,
    height: row.height,
    license: row.license,
    licenseUrl: row.licenseUrl,
    artist: row.artist,
    hidden: row.hidden,
    fetchedAt: row.fetchedAt.toISOString(),
  };
}

/**
 * ADAPTER: one REPEATABLE READ transaction, so cross-table references in the atlas are consistent
 * (visible media included).
 */
@Injectable()
export class PrismaAtlasReader extends AtlasReader {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async read(): Promise<Atlas> {
    const db = this.db;
    const [eras, people, battles, reigns, dynasties, cities, places, media] =
      await db.$transaction(
        [
          db.era.findMany({ orderBy: ORDER.eras }),
          db.person.findMany({ orderBy: ORDER.people }),
          db.battle.findMany({ orderBy: ORDER.battles }),
          db.reign.findMany({ orderBy: ORDER.reigns }),
          db.dynasty.findMany({ orderBy: ORDER.dynasties }),
          db.city.findMany({ orderBy: ORDER.cities }),
          db.place.findMany({ orderBy: ORDER.places }),
          db.media.findMany({ where: { hidden: false } }),
        ],
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );

    const records = {
      eras: eras.map(toEra),
      people: people.map(toPerson),
      battles: battles.map(toBattle),
      reigns: reigns.map(toReign),
      dynasties: dynasties.map(toDynasty),
      cities: cities.map(toCity),
      places: places.map(toPlace),
    };
    return {
      ...records,
      images: toAtlasImages(media.map(toAtlasMediaRow), records),
    };
  }
}
