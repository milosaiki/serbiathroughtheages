import { z } from 'zod';

/**
 * Typed, validated runtime configuration. An abstract class so it doubles as the DI token.
 * The value is built once at boot by `parseEnv` and `toAppConfig`.
 */
export abstract class AppConfig {
  abstract readonly databaseUrl: string;
  abstract readonly port: number;
  abstract readonly jwt: {
    readonly secret: string;
    readonly ttlSeconds: number;
  };
  /** Null when WEB_REVALIDATE_URL is unset, in which case the webhook is skipped. */
  abstract readonly revalidation: {
    readonly url: string;
    readonly secret: string;
  } | null;
  abstract readonly corsOrigins: readonly string[];
  abstract readonly wikiSync: WikiSyncConfig;
  /** Claude settings for the Wikipedia sync extraction step. */
  abstract readonly llm: LlmConfig;
}

export type WikiSyncConfig = {
  /** False turns the cron schedule off; manual runs still work. */
  readonly enabled: boolean;
  readonly cron: string;
  /** Null only when the job is disabled and no User-Agent is configured: manual runs are refused then. */
  readonly userAgent: string | null;
  readonly staleMinutes: number;
};

export const ANTHROPIC_EFFORTS = [
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
] as const;
export type AnthropicEffort = (typeof ANTHROPIC_EFFORTS)[number];

export type LlmConfig = {
  /** Null when ANTHROPIC_API_KEY is unset: the Claude step is skipped. */
  readonly apiKey: string | null;
  readonly model: string;
  readonly effort: AnthropicEffort;
  /** USD per million tokens. */
  readonly prices: {
    readonly input: number;
    readonly output: number;
    readonly cacheRead: number;
    readonly cacheWrite: number;
  };
};

function blankAsUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}

function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess(blankAsUndefined, schema.optional());
}

/** Wikimedia's User-Agent policy wants a way to reach the operator: a URL or an email address. */
function hasContactInfo(userAgent: string): boolean {
  return (
    /https?:\/\/\S+/.test(userAgent) ||
    /[^\s@()<>;]+@[^\s@()<>;]+\.[a-z]{2,}/i.test(userAgent)
  );
}

const booleanFlag = z.preprocess(
  blankAsUndefined,
  z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
);

function price(defaultValue: number) {
  return z.preprocess(
    blankAsUndefined,
    z.coerce.number().min(0).max(1000).default(defaultValue),
  );
}

/** Five or six space-separated cron fields; the scheduler rejects anything it cannot parse at boot. */
const cronExpression = z
  .string()
  .trim()
  .regex(/^(\S+\s+){4,5}\S+$/, 'Must be a cron expression with 5 or 6 fields');

/** The Claude subset of the environment, also used by the eval script (eval/wiki-extract). */
export const llmEnvSchema = z.object({
  ANTHROPIC_API_KEY: optional(
    z.string().min(10, 'ANTHROPIC_API_KEY looks too short'),
  ),
  ANTHROPIC_MODEL: z.preprocess(
    blankAsUndefined,
    z.string().min(1).default('claude-opus-5-5'),
  ),
  ANTHROPIC_EFFORT: z.preprocess(
    blankAsUndefined,
    z.enum(ANTHROPIC_EFFORTS).default('medium'),
  ),
  // Claude Opus 5.5 list prices; cache writes (5 min TTL) cost 1.25x input.
  ANTHROPIC_PRICE_INPUT_PER_MTOK: price(4),
  ANTHROPIC_PRICE_OUTPUT_PER_MTOK: price(20),
  ANTHROPIC_PRICE_CACHE_READ_PER_MTOK: price(0.2),
  ANTHROPIC_PRICE_CACHE_WRITE_PER_MTOK: price(5),
});

export type LlmEnv = z.infer<typeof llmEnvSchema>;

export function toLlmConfig(env: LlmEnv): LlmConfig {
  return {
    apiKey: env.ANTHROPIC_API_KEY ?? null,
    model: env.ANTHROPIC_MODEL,
    effort: env.ANTHROPIC_EFFORT,
    prices: {
      input: env.ANTHROPIC_PRICE_INPUT_PER_MTOK,
      output: env.ANTHROPIC_PRICE_OUTPUT_PER_MTOK,
      cacheRead: env.ANTHROPIC_PRICE_CACHE_READ_PER_MTOK,
      cacheWrite: env.ANTHROPIC_PRICE_CACHE_WRITE_PER_MTOK,
    },
  };
}

const postgresUrl = z
  .string()
  .regex(/^postgres(ql)?:\/\/.+/, 'Must be a postgres:// connection URL');

export const envSchema = z
  .object({
    DATABASE_URL: postgresUrl,
    PORT: z.preprocess(
      blankAsUndefined,
      z.coerce.number().int().min(1).max(65535).default(4000),
    ),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_TTL_SECONDS: z.preprocess(
      blankAsUndefined,
      z.coerce.number().int().min(60).max(604800).default(28800),
    ),
    WEB_REVALIDATE_URL: optional(z.url({ protocol: /^https?$/ })),
    REVALIDATE_SECRET: optional(
      z.string().min(16, 'REVALIDATE_SECRET must be at least 16 characters'),
    ),
    CORS_ORIGINS: optional(z.string()),
    WIKI_SYNC_ENABLED: booleanFlag,
    WIKI_SYNC_CRON: z.preprocess(
      blankAsUndefined,
      cronExpression.default('0 3 1 * *'),
    ),
    WIKI_USER_AGENT: optional(
      z
        .string()
        .trim()
        .min(10)
        .max(300)
        .refine(
          hasContactInfo,
          'WIKI_USER_AGENT must include contact information (a URL or an email address)',
        ),
    ),
    WIKI_SYNC_STALE_MINUTES: z.preprocess(
      blankAsUndefined,
      z.coerce.number().int().min(5).max(1440).default(60),
    ),
  })
  .extend(llmEnvSchema.shape)
  .superRefine((env, ctx) => {
    if (env.WIKI_SYNC_ENABLED && env.WIKI_USER_AGENT === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['WIKI_USER_AGENT'],
        message:
          'Required when WIKI_SYNC_ENABLED is true (Wikimedia policy: name the client and give contact info)',
      });
    }
    if (
      env.WEB_REVALIDATE_URL !== undefined &&
      env.REVALIDATE_SECRET === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['REVALIDATE_SECRET'],
        message: 'Required when WEB_REVALIDATE_URL is set',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** For one-off entrypoints (migrations) that need only the database, not the full app config. */
export function parseDatabaseUrl(raw: Record<string, unknown>): string {
  const result = postgresUrl.safeParse(raw.DATABASE_URL);

  if (!result.success) {
    throw new Error(
      'Invalid environment configuration:\n  - DATABASE_URL: Must be a postgres:// connection URL',
    );
  }

  return result.data;
}

export function loadDatabaseUrl(): string {
  return parseDatabaseUrl(process.env);
}

/** Validates raw environment variables. Throws a readable error listing every problem. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

export function toAppConfig(env: Env): AppConfig {
  const revalidation =
    env.WEB_REVALIDATE_URL !== undefined && env.REVALIDATE_SECRET !== undefined
      ? { url: env.WEB_REVALIDATE_URL, secret: env.REVALIDATE_SECRET }
      : null;
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    databaseUrl: env.DATABASE_URL,
    port: env.PORT,
    jwt: { secret: env.JWT_SECRET, ttlSeconds: env.JWT_TTL_SECONDS },
    revalidation,
    corsOrigins,
    wikiSync: {
      enabled: env.WIKI_SYNC_ENABLED,
      cron: env.WIKI_SYNC_CRON,
      userAgent: env.WIKI_USER_AGENT ?? null,
      staleMinutes: env.WIKI_SYNC_STALE_MINUTES,
    },
    llm: toLlmConfig(env),
  };
}

const seedEnvSchema = z.object({
  DATABASE_URL: postgresUrl,
  ADMIN_EMAIL: optional(z.email()),
  ADMIN_PASSWORD: optional(
    z.string().min(12, 'ADMIN_PASSWORD must be at least 12 characters'),
  ),
});

export type SeedConfig = {
  databaseUrl: string;
  /** Null when ADMIN_EMAIL or ADMIN_PASSWORD is unset, in which case the admin upsert is skipped. */
  admin: { email: string; password: string } | null;
};

/** Config for the standalone seed script (prisma/seed.ts). Expects dotenv to have run already. */
export function loadSeedConfig(
  raw: Record<string, unknown> = process.env,
): SeedConfig {
  const env = seedEnvSchema.parse(raw);
  const admin =
    env.ADMIN_EMAIL !== undefined && env.ADMIN_PASSWORD !== undefined
      ? { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }
      : null;
  return { databaseUrl: env.DATABASE_URL, admin };
}
