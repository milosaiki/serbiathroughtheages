import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { AutoParseableBetaOutputFormat } from '@anthropic-ai/sdk/lib/beta-parser';
import type {
  BetaMessageParam,
  BetaUsage,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { Logger } from '@nestjs/common';
import type { z } from 'zod';
import type { LlmConfig } from '../../../../shared/config/app-config.js';
import { toFieldIssues } from '../../../../shared/http/schema-validation.js';
import {
  ArticleExtractor,
  type ExtractionOutcome,
  type ProfileInput,
  type ProfileOutcome,
  type SectionInput,
} from '../../application/ports/article-extractor.port.js';
import type { LlmUsage } from '../../domain/sync-run.js';
import {
  EXTRACT_PROFILE_MAX_TOKENS,
  EXTRACT_PROFILE_PROMPT_VERSION,
  profileRepairInstruction,
  profileStrictSchema,
  profileSystemPrompt,
  profileUserMessage,
  profileWireSchema,
} from '../prompts/extract-profile.v1.js';
import {
  EXTRACT_SECTION_MAX_TOKENS,
  EXTRACT_SECTION_PROMPT_VERSION,
  EXTRACT_SECTION_SYSTEM,
  extractionStrictSchema,
  extractionWireSchema,
  renderSection,
  repairInstruction,
} from '../prompts/extract-section.v1.js';

/** Server-side refusal fallback (docs/wiki-sync.md, "Claude"). */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const TIMEOUT_MS = 90_000;
/** The SDK retries 429/5xx/timeouts with exponential backoff, honouring retry-after. */
const MAX_RETRIES = 2;

type Validated<T> =
  { ok: true; value: T } | { ok: false; issues: string; raw: string };

/** Never throws, so a bad reply stays inspectable and can be repaired instead of failing the call. */
function validator<T>(schema: z.ZodType<T>): (raw: string) => Validated<T> {
  return (raw) => {
    let json: unknown;
    try {
      json = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      return { ok: false, issues: '- the reply is not valid JSON', raw };
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      const issues = toFieldIssues(parsed.error.issues)
        .slice(0, 10)
        .map((i) => `- ${i.path || '(root)'}: ${i.message}`)
        .join('\n');
      return { ok: false, issues, raw };
    }
    return { ok: true, value: parsed.data };
  };
}

/** zodOutputFormat's JSON schema for the wire shape, with our non-throwing strict validator as the parser. */
function outputFormat<T>(
  wire: Pick<AutoParseableBetaOutputFormat<unknown>, 'type' | 'schema'>,
  strict: z.ZodType<T>,
): AutoParseableBetaOutputFormat<Validated<T>> {
  return { type: wire.type, schema: wire.schema, parse: validator(strict) };
}

const SECTION_FORMAT = outputFormat(
  betaZodOutputFormat(extractionWireSchema),
  extractionStrictSchema,
);
/** Converted once: the strict schema varies per record (its source URLs), the wire never does. */
const PROFILE_WIRE = betaZodOutputFormat(profileWireSchema);

function addUsage(a: LlmUsage, b: LlmUsage): LlmUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    costUsd: a.costUsd + b.costUsd,
  };
}

export function costOf(
  usage: Omit<LlmUsage, 'costUsd'>,
  prices: LlmConfig['prices'],
): number {
  const perToken = (pricePerMTok: number): number => pricePerMTok / 1_000_000;
  const cost =
    usage.inputTokens * perToken(prices.input) +
    usage.outputTokens * perToken(prices.output) +
    usage.cacheReadTokens * perToken(prices.cacheRead) +
    usage.cacheWriteTokens * perToken(prices.cacheWrite);
  return Math.round(cost * 1e6) / 1e6;
}

type Attempt<T> = {
  validated: Validated<T> | null;
  refused: boolean;
  usage: LlmUsage;
};

/** One prompt's request: static system prompt (cached), variable user message, parser and repair text. */
type PromptCall<T> = {
  readonly prompt: 'extract-section' | 'extract-profile';
  /** For log lines only. */
  readonly label: string;
  readonly system: string;
  readonly user: string;
  readonly maxTokens: number;
  readonly format: AutoParseableBetaOutputFormat<Validated<T>>;
  readonly repair: (issues: string) => string;
};

type Completion<T> =
  | { kind: 'ok'; value: T; usage: LlmUsage }
  | { kind: 'refused'; usage: LlmUsage }
  | { kind: 'invalid'; usage: LlmUsage; issues: string };

/** ADAPTER: Claude through the beta Messages API (`parse` + structured output + server-side refusal fallback). */
export class AnthropicArticleExtractor extends ArticleExtractor {
  readonly enabled = true;
  readonly promptVersion = EXTRACT_SECTION_PROMPT_VERSION;
  readonly profilePromptVersion = EXTRACT_PROFILE_PROMPT_VERSION;
  readonly model: string;
  private readonly client: Anthropic;
  private readonly logger = new Logger('ArticleExtractor');

  constructor(private readonly config: LlmConfig & { apiKey: string }) {
    super();
    this.model = config.model;
    this.client = new Anthropic({
      apiKey: config.apiKey,
      timeout: TIMEOUT_MS,
      maxRetries: MAX_RETRIES,
    });
  }

  async extract(section: SectionInput): Promise<ExtractionOutcome> {
    const done = await this.complete({
      prompt: 'extract-section',
      label: section.heading,
      system: EXTRACT_SECTION_SYSTEM,
      user: renderSection(section),
      maxTokens: EXTRACT_SECTION_MAX_TOKENS,
      format: SECTION_FORMAT,
      repair: repairInstruction,
    });
    return done.kind === 'ok'
      ? { kind: 'ok', extraction: done.value, usage: done.usage }
      : done;
  }

  async extractProfile(input: ProfileInput): Promise<ProfileOutcome> {
    const done = await this.complete({
      prompt: 'extract-profile',
      label: `${input.entityType}/${input.name}`,
      system: profileSystemPrompt(input.entityType),
      user: profileUserMessage(input),
      maxTokens: EXTRACT_PROFILE_MAX_TOKENS,
      format: outputFormat(
        PROFILE_WIRE,
        profileStrictSchema(
          input.entityType,
          input.sources.map((s) => s.url),
        ),
      ),
      repair: profileRepairInstruction,
    });
    return done.kind === 'ok'
      ? { kind: 'ok', profile: done.value, usage: done.usage }
      : done;
  }

  /** One call, plus one repair attempt (its reply and the validation errors shown back) when invalid. */
  private async complete<T>(request: PromptCall<T>): Promise<Completion<T>> {
    const messages: BetaMessageParam[] = [
      { role: 'user', content: request.user },
    ];
    const first = await this.call(request, messages, 'extract');
    if (first.refused) {
      return { kind: 'refused', usage: first.usage };
    }
    if (first.validated?.ok) {
      return { kind: 'ok', value: first.validated.value, usage: first.usage };
    }

    const issues = first.validated?.issues ?? '- the reply had no text';
    const repair = await this.call(
      request,
      [
        ...messages,
        { role: 'assistant', content: first.validated?.raw || '{}' },
        { role: 'user', content: request.repair(issues) },
      ],
      'repair',
    );
    const usage = addUsage(first.usage, repair.usage);
    if (repair.refused) {
      return { kind: 'refused', usage };
    }
    if (repair.validated?.ok) {
      return { kind: 'ok', value: repair.validated.value, usage };
    }
    this.logger.warn(
      `${request.prompt} output invalid twice for "${request.label.slice(0, 60)}" (possible probing or a parsing bug)`,
    );
    return {
      kind: 'invalid',
      usage,
      issues: repair.validated?.issues ?? '- the reply had no text',
    };
  }

  private async call<T>(
    request: PromptCall<T>,
    messages: BetaMessageParam[],
    step: 'extract' | 'repair',
  ): Promise<Attempt<T>> {
    const response = await this.client.beta.messages.parse({
      model: this.config.model,
      max_tokens: request.maxTokens,
      betas: [FALLBACK_BETA],
      fallbacks: 'default',
      // Static instructions + schema first, with the cache breakpoint; the untrusted input follows.
      system: [
        {
          type: 'text',
          text: request.system,
          cache_control: { type: 'ephemeral' },
        },
      ],
      output_config: { effort: this.config.effort, format: request.format },
      messages,
    });
    const usage = this.usageOf(response.usage);
    this.logger.log(
      `${request.prompt} ${step} "${request.label.slice(0, 60)}" model=${response.model} stop=${response.stop_reason ?? 'none'} ` +
        `in=${usage.inputTokens} out=${usage.outputTokens} cacheRead=${usage.cacheReadTokens} ` +
        `cacheWrite=${usage.cacheWriteTokens} cost=$${usage.costUsd.toFixed(4)}`,
    );
    return {
      validated: response.parsed_output,
      refused: response.stop_reason === 'refusal',
      usage,
    };
  }

  private usageOf(usage: BetaUsage): LlmUsage {
    const tokens = {
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    };
    return { ...tokens, costUsd: costOf(tokens, this.config.prices) };
  }
}

/** Bound when ANTHROPIC_API_KEY is unset: the run skips the Claude step and reports llmEnabled: false. */
export class DisabledArticleExtractor extends ArticleExtractor {
  readonly enabled = false;
  readonly promptVersion = EXTRACT_SECTION_PROMPT_VERSION;
  readonly profilePromptVersion = EXTRACT_PROFILE_PROMPT_VERSION;

  constructor(readonly model: string) {
    super();
  }

  extract(): Promise<ExtractionOutcome> {
    return Promise.reject(
      new Error('The Claude step is disabled (ANTHROPIC_API_KEY is unset)'),
    );
  }

  extractProfile(): Promise<ProfileOutcome> {
    return Promise.reject(
      new Error('The Claude step is disabled (ANTHROPIC_API_KEY is unset)'),
    );
  }
}
