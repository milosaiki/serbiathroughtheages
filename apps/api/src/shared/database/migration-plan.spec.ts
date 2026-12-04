import { describe, expect, it } from 'vitest';
import {
  FailedMigrationError,
  planMigrations,
  type AppliedMigration,
  type MigrationFile,
} from './migration-plan.js';

const file = (name: string, checksum = `sum-${name}`): MigrationFile => ({
  name,
  checksum,
  sql: 'select 1',
});
const done = (name: string, checksum = `sum-${name}`): AppliedMigration => ({
  name,
  checksum,
  finishedAt: new Date(),
  rolledBackAt: null,
});

describe('planMigrations', () => {
  it('returns unapplied migrations in lexical order', () => {
    const plan = planMigrations(
      [file('20261201_b'), file('20261101_a'), file('20261115_c')],
      [done('20261101_a')],
    );

    expect(plan.pending.map((m) => m.name)).toEqual([
      '20261115_c',
      '20261201_b',
    ]);
  });

  it('has nothing pending when everything is applied', () => {
    expect(planMigrations([file('a')], [done('a')]).pending).toEqual([]);
  });

  it('refuses to continue after a failed migration', () => {
    const failed: AppliedMigration = {
      name: 'a',
      checksum: 'sum-a',
      finishedAt: null,
      rolledBackAt: null,
    };

    expect(() => planMigrations([file('a'), file('b')], [failed])).toThrow(
      FailedMigrationError,
    );
  });

  it('re-applies a migration that was rolled back', () => {
    const rolledBack: AppliedMigration = {
      name: 'a',
      checksum: 'sum-a',
      finishedAt: null,
      rolledBackAt: new Date(),
    };

    expect(
      planMigrations([file('a')], [rolledBack]).pending.map((m) => m.name),
    ).toEqual(['a']);
  });

  it('reports modified and unknown migrations without failing', () => {
    const plan = planMigrations(
      [file('a', 'changed')],
      [done('a'), done('gone')],
    );

    expect(plan.modified).toEqual(['a']);
    expect(plan.unknown).toEqual(['gone']);
    expect(plan.pending).toEqual([]);
  });
});
