// Prisma 7 CLI configuration. The CLI no longer reads .env by itself, so dotenv loads it here.
// DATABASE_URL is needed by migrate/seed only. `prisma generate` must also work without it
// (CI typecheck, Docker build stage), so the datasource is omitted when the variable is unset,
// rather than using `env()`, which throws.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
