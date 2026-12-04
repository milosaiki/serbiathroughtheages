// Container entrypoint step: `node dist/migrate.js && node dist/main.js`.
// Applies pending migrations from prisma/migrations (see shared/database/migrator.ts).

import { join } from 'node:path';
import { loadDatabaseUrl } from './shared/config/app-config.js';
import { runMigrations } from './shared/database/migrator.js';

function log(message: string): void {
  console.log(`[migrate] ${message}`);
}

async function main(): Promise<void> {
  const databaseUrl = loadDatabaseUrl();
  // dist/migrate.js → apps/api/prisma/migrations
  const migrationsDir = join(import.meta.dirname, '..', 'prisma', 'migrations');

  const applied = await runMigrations(databaseUrl, migrationsDir, log);
  log(
    applied === 0 ? 'no pending migrations' : `applied ${applied} migration(s)`,
  );
}

try {
  await main();
} catch (error) {
  console.error(
    '[migrate] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
}
