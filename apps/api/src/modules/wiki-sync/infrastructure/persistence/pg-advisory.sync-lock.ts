import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import { AppConfig } from '../../../../shared/config/app-config.js';
import {
  SyncLock,
  type SyncLockHandle,
} from '../../application/ports/repositories.port.js';

/** "WIKI" in ASCII. Distinct from the migrator's / Prisma's 72707369. */
export const WIKI_SYNC_LOCK_KEY = 0x57494b49;

/**
 * ADAPTER: a session-level Postgres advisory lock (pg_try_advisory_lock) on a dedicated connection,
 * held for the whole run. If the process dies, the connection drops and Postgres releases the lock.
 * A direct connection is required (not a transaction-mode pooler).
 */
@Injectable()
export class PgAdvisorySyncLock extends SyncLock implements OnModuleDestroy {
  private readonly logger = new Logger('SyncLock');
  private readonly open = new Set<pg.Client>();

  constructor(private readonly config: AppConfig) {
    super();
  }

  async tryAcquire(): Promise<SyncLockHandle | null> {
    const client = new pg.Client({
      connectionString: this.config.databaseUrl,
      connectionTimeoutMillis: 10_000,
    });
    client.on('error', (error) =>
      this.logger.error(`sync lock connection lost: ${error.message}`),
    );
    await client.connect();
    try {
      const { rows } = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [WIKI_SYNC_LOCK_KEY],
      );
      if (rows[0]?.locked !== true) {
        await client.end();
        return null;
      }
    } catch (error) {
      await client.end().catch(() => undefined);
      throw error;
    }
    this.open.add(client);
    return { release: () => this.release(client) };
  }

  private async release(client: pg.Client): Promise<void> {
    if (!this.open.delete(client)) {
      return;
    }
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [WIKI_SYNC_LOCK_KEY]);
    } finally {
      await client.end();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      [...this.open].map((client) => client.end().catch(() => undefined)),
    );
    this.open.clear();
  }
}
