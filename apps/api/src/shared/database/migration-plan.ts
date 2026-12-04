// Pure planning logic for the startup migrator (see migrator.ts). No I/O, so it is unit-testable.
//
// Semantics mirror `prisma migrate deploy`, whose bookkeeping table (_prisma_migrations) we share:
// - migrations are the folders under prisma/migrations, applied in lexical order;
// - a row with finished_at = null and rolled_back_at = null is a failed migration: refuse to continue;
// - checksum = sha256(hex) of migration.sql; a mismatch on an applied migration is reported, not fatal.

export type MigrationFile = { name: string; checksum: string; sql: string };

export type AppliedMigration = {
  name: string;
  checksum: string;
  finishedAt: Date | null;
  rolledBackAt: Date | null;
};

export type MigrationPlan = {
  pending: MigrationFile[];
  /** Applied migrations whose file changed after they ran. */
  modified: string[];
  /** Applied in the database but missing on disk. */
  unknown: string[];
};

export class FailedMigrationError extends Error {
  constructor(readonly migrationName: string) {
    super(
      `Migration "${migrationName}" failed previously and was not rolled back. ` +
        `Fix the database, then mark it resolved: npx prisma migrate resolve --rolled-back "${migrationName}" (or --applied).`,
    );
    this.name = 'FailedMigrationError';
  }
}

function isFailed(row: AppliedMigration): boolean {
  return row.finishedAt === null && row.rolledBackAt === null;
}

function isApplied(row: AppliedMigration): boolean {
  return row.finishedAt !== null && row.rolledBackAt === null;
}

export function planMigrations(
  files: MigrationFile[],
  rows: AppliedMigration[],
): MigrationPlan {
  const failed = rows.find(isFailed);

  if (failed) {
    throw new FailedMigrationError(failed.name);
  }

  const applied = new Map(rows.filter(isApplied).map((row) => [row.name, row]));
  const onDisk = new Set(files.map((file) => file.name));
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));

  return {
    pending: sorted.filter((file) => !applied.has(file.name)),
    modified: sorted
      .filter(
        (file) =>
          applied.has(file.name) &&
          applied.get(file.name)?.checksum !== file.checksum,
      )
      .map((file) => file.name),
    unknown: [...applied.keys()].filter((name) => !onDisk.has(name)),
  };
}
