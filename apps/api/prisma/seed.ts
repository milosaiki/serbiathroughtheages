// Seeds the canonical content from @srb/seed/atlas.json and the admin user.
// Idempotent: everything is upserted in FK order inside one transaction; nothing is deleted,
// so content added through the admin survives a re-seed. Run with `npm run db:seed -w api`.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  battleCreateSchema,
  cityCreateSchema,
  dynastyCreateSchema,
  eraCreateSchema,
  personCreateSchema,
  placeCreateSchema,
  reignCreateSchema,
} from '@srb/contracts';
import { z } from 'zod';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { normalizeEmail } from '../src/modules/auth/domain/admin-user.js';
import { ScryptPasswordHasher } from '../src/modules/auth/infrastructure/scrypt-password.hasher.js';
import { loadSeedConfig } from '../src/shared/config/app-config.js';
import {
  battleColumns,
  cityColumns,
  dynastyColumns,
  eraColumns,
  personColumns,
  placeColumns,
  reignColumns,
} from '../src/shared/prisma/content.mappers.js';

// The seed is validated with the same write schemas as the admin API, so bad seed data fails loudly.
const seedSchema = z.object({
  eras: z.array(eraCreateSchema),
  people: z.array(personCreateSchema),
  battles: z.array(battleCreateSchema),
  reigns: z.array(reignCreateSchema),
  dynasties: z.array(dynastyCreateSchema),
  cities: z.array(cityCreateSchema),
  places: z.array(placeCreateSchema),
});

type Seed = z.infer<typeof seedSchema>;

async function readSeed(): Promise<Seed> {
  const path = createRequire(import.meta.url).resolve('@srb/seed/atlas.json');
  const raw: unknown = JSON.parse(await readFile(path, 'utf8'));
  return seedSchema.parse(raw);
}

type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

async function upsertContent(tx: Tx, seed: Seed): Promise<void> {
  // FK order: cities <- eras <- (people) <- battles, reigns; dynasties and places stand alone.
  for (const c of seed.cities) {
    await tx.city.upsert({
      where: { id: c.id },
      create: { id: c.id, ...cityColumns(c) },
      update: cityColumns(c),
    });
  }
  for (const e of seed.eras) {
    await tx.era.upsert({
      where: { id: e.id },
      create: { id: e.id, ...eraColumns(e) },
      update: eraColumns(e),
    });
  }
  for (const p of seed.people) {
    await tx.person.upsert({
      where: { id: p.id },
      create: { id: p.id, ...personColumns(p) },
      update: personColumns(p),
    });
  }
  for (const b of seed.battles) {
    await tx.battle.upsert({
      where: { id: b.id },
      create: { id: b.id, ...battleColumns(b) },
      update: battleColumns(b),
    });
  }
  // Seed reigns carry no id: `sort` is their natural key and the database generates the UUID.
  for (const r of seed.reigns) {
    await tx.reign.upsert({
      where: { sort: r.sort },
      create: reignColumns(r),
      update: reignColumns(r),
    });
  }
  for (const d of seed.dynasties) {
    await tx.dynasty.upsert({
      where: { id: d.id },
      create: { id: d.id, ...dynastyColumns(d) },
      update: dynastyColumns(d),
    });
  }
  for (const p of seed.places) {
    await tx.place.upsert({
      where: { id: p.id },
      create: { id: p.id, ...placeColumns(p) },
      update: placeColumns(p),
    });
  }
}

async function main(): Promise<void> {
  const config = loadSeedConfig();
  const seed = await readSeed();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: config.databaseUrl }),
  });

  try {
    // Hash outside the transaction: scrypt is deliberately slow.
    const admin = config.admin;
    const passwordHash = admin
      ? await new ScryptPasswordHasher().hash(admin.password)
      : null;

    await prisma.$transaction(
      async (tx) => {
        await upsertContent(tx, seed);
        if (admin && passwordHash) {
          const email = normalizeEmail(admin.email);
          await tx.adminUser.upsert({
            where: { email },
            create: { email, passwordHash },
            update: { passwordHash },
          });
        }
      },
      { timeout: 60_000 },
    );

    const counts = Object.entries(seed).map(
      ([table, rows]) => `${table}=${rows.length}`,
    );
    console.log(`Seeded ${counts.join(' ')}`);
    if (admin) {
      console.log(`Admin user upserted: ${normalizeEmail(admin.email)}`);
    } else {
      console.log(
        'ADMIN_EMAIL / ADMIN_PASSWORD not set: skipped the admin user',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
