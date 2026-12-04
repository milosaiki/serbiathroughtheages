import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import { AppConfig } from '../../../../shared/config/app-config.js';
import { EntityWriteLock } from '../../application/ports/repositories.port.js';
import type { EntityRef } from '../../domain/sync-entity.js';
import { entityLockKey } from './prisma-wiki-sync.repositories.js';

/** How long an accept waits for another accept of the same record before giving up. */
export const ENTITY_WRITE_LOCK_TIMEOUT = '15s';

/**
 * ADAPTER: a session-level Postgres advisory lock per record (pg_advisory_lock on
 * hashtextextended('entity-write:<type>:<id>', 0)), held on a dedicated connection while the
 * accept reads, patches and writes the record back. The content write goes through the content
 * module's own repository (another connection), so a transaction-scoped lock could not cover it.
 * Released in `finally`; if the process dies the connection drops and Postgres releases it. Waits at
 * most ENTITY_WRITE_LOCK_TIMEOUT (lock_timeout), then the accept fails and the suggestion stays
 * pending. A direct connection is required (not a transaction-mode pooler).
 */
@Injectable()
export class PgAdvisoryEntityWriteLock
  extends EntityWriteLock
  implements OnModuleDestroy
{
  private readonly logger = new Logger('EntityWriteLock');
  private readonly open = new Set<pg.Client>();

  constructor(private readonly config: AppConfig) {
    super();
  }

  async withLock<T>(ref: EntityRef, fn: () => Promise<T>): Promise<T> {
    const key = entityLockKey('entity-write', ref);
    const client = new pg.Client({
      connectionString: this.config.databaseUrl,
      connectionTimeoutMillis: 10_000,
    });
    client.on('error', (error) =>
      this.logger.error(`entity write lock connection lost: ${error.message}`),
    );
    await client.connect();
    this.open.add(client);
    try {
      await client.query(`SET lock_timeout = '${ENTITY_WRITE_LOCK_TIMEOUT}'`);
      await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [
        key,
      ]);
      try {
        return await fn();
      } finally {
        await client
          .query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [key])
          .catch(() => undefined); // closing the session below releases it anyway
      }
    } finally {
      this.open.delete(client);
      await client.end().catch(() => undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      [...this.open].map((client) => client.end().catch(() => undefined)),
    );
    this.open.clear();
  }
}
