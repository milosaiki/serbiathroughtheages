// Applies pending Prisma migrations at container start without shipping the Prisma CLI
// (which, with Studio and its embedded Postgres, would add ~245 MB to the image).
//
// It writes the same _prisma_migrations rows and takes the same advisory lock as
// `prisma migrate deploy`, so the two are interchangeable: developers keep using
// `prisma migrate dev` locally, and `prisma migrate status` reads what this wrote.

import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import {
  planMigrations,
  type AppliedMigration,
  type MigrationFile,
} from './migration-plan.js';

/** Same key Prisma's schema engine uses, so this and the Prisma CLI never run concurrently. */
const PRISMA_ADVISORY_LOCK = 72707369;

const CREATE_TABLE = `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id"                  VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum"            VARCHAR(64) NOT NULL,
  "finished_at"         TIMESTAMPTZ,
  "migration_name"      VARCHAR(255) NOT NULL,
  "logs"                TEXT,
  "rolled_back_at"      TIMESTAMPTZ,
  "started_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

type Log = (message: string) => void;

type MigrationRow = {
  migration_name: string;
  checksum: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
};

export async function readMigrationFiles(
  dir: string,
): Promise<MigrationFile[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const folders = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  return Promise.all(
    folders.map(async (name) => {
      const sql = await readFile(join(dir, name, 'migration.sql'), 'utf8');
      return {
        name,
        sql,
        checksum: createHash('sha256').update(sql, 'utf8').digest('hex'),
      };
    }),
  );
}

async function readApplied(client: pg.Client): Promise<AppliedMigration[]> {
  const { rows } = await client.query<MigrationRow>(
    'SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at',
  );

  return rows.map((row) => ({
    name: row.migration_name,
    checksum: row.checksum,
    finishedAt: row.finished_at,
    rolledBackAt: row.rolled_back_at,
  }));
}

async function applyOne(
  client: pg.Client,
  migration: MigrationFile,
): Promise<void> {
  const id = randomUUID();

  await client.query(
    'INSERT INTO "_prisma_migrations" (id, checksum, migration_name, started_at) VALUES ($1, $2, $3, now())',
    [id, migration.checksum, migration.name],
  );

  try {
    // Simple-protocol query (no params): the script runs as Prisma runs it, so a lone
    // CREATE INDEX CONCURRENTLY migration still works.
    await client.query(migration.sql);
  } catch (error) {
    const logs = error instanceof Error ? error.message : String(error);
    await client.query(
      'UPDATE "_prisma_migrations" SET logs = $2 WHERE id = $1',
      [id, logs],
    );
    throw error;
  }

  await client.query(
    'UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1',
    [id],
  );
}

export async function runMigrations(
  databaseUrl: string,
  migrationsDir: string,
  log: Log,
): Promise<number> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [PRISMA_ADVISORY_LOCK]);
    await client.query(CREATE_TABLE);

    const plan = planMigrations(
      await readMigrationFiles(migrationsDir),
      await readApplied(client),
    );

    for (const name of plan.modified) {
      log(
        `warning: applied migration "${name}" was modified after it ran (checksum differs)`,
      );
    }

    for (const name of plan.unknown) {
      log(
        `warning: migration "${name}" is recorded in the database but missing from ${migrationsDir}`,
      );
    }

    for (const migration of plan.pending) {
      log(`applying ${migration.name}`);
      await applyOne(client, migration);
    }

    return plan.pending.length;
  } finally {
    await client.end();
  }
}
