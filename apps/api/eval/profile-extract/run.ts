// Golden-set eval for the extract-profile prompt. CALLS THE PAID ANTHROPIC API: run it deliberately,
// on every prompt, model or parameter change:  npm run eval:profile-extract -w api
// Reads ANTHROPIC_* from the environment / apps/api/.env. Writes results next to the prompt version
// (eval/profile-extract/results/<prompt version>.json) and exits 1 if any assertion fails.
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  llmEnvSchema,
  toLlmConfig,
} from '../../src/shared/config/app-config.js';
import { AnthropicArticleExtractor } from '../../src/modules/wiki-sync/infrastructure/anthropic/anthropic-article.extractor.js';
import { assertProfile, type Check } from './assertions.js';
import { PROFILE_FIXTURES } from './fixtures.js';

type Result = {
  fixture: string;
  outcome: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  checks: Check[];
};

async function main(): Promise<number> {
  const config = toLlmConfig(llmEnvSchema.parse(process.env));
  if (config.apiKey === null) {
    console.error('ANTHROPIC_API_KEY is not set; the eval calls the real API.');
    return 1;
  }
  const extractor = new AnthropicArticleExtractor({
    ...config,
    apiKey: config.apiKey,
  });
  const results: Result[] = [];

  for (const fixture of PROFILE_FIXTURES) {
    const started = Date.now();
    const outcome = await extractor.extractProfile(fixture.input);
    const checks = assertProfile(fixture, outcome);
    results.push({
      fixture: fixture.name,
      outcome: outcome.kind,
      latencyMs: Date.now() - started,
      inputTokens: outcome.usage.inputTokens,
      outputTokens: outcome.usage.outputTokens,
      cacheReadTokens: outcome.usage.cacheReadTokens,
      cacheWriteTokens: outcome.usage.cacheWriteTokens,
      costUsd: outcome.usage.costUsd,
      checks,
    });
    for (const c of checks) {
      console.log(
        `${c.pass ? 'PASS' : 'FAIL'}  ${fixture.name.padEnd(17)} ${c.name}${c.pass ? '' : `  (${c.detail ?? ''})`}`,
      );
    }
  }

  const all = results.flatMap((r) => r.checks);
  const passed = all.filter((c) => c.pass).length;
  const summary = {
    promptVersion: extractor.profilePromptVersion,
    model: config.model,
    effort: config.effort,
    ranAt: new Date().toISOString(),
    schemaValidRate:
      results.filter((r) => r.outcome === 'ok').length / results.length,
    assertionPassRate: passed / all.length,
    totalCostUsd:
      Math.round(results.reduce((sum, r) => sum + r.costUsd, 0) * 1e6) / 1e6,
    meanLatencyMs: Math.round(
      results.reduce((sum, r) => sum + r.latencyMs, 0) / results.length,
    ),
    results,
  };
  console.log(
    `\n${extractor.profilePromptVersion} on ${config.model}: ${passed}/${all.length} assertions, ` +
      `schema-valid ${(summary.schemaValidRate * 100).toFixed(0)}%, cost $${summary.totalCostUsd.toFixed(4)}, mean ${summary.meanLatencyMs} ms`,
  );

  const dir = join(import.meta.dirname, 'results');
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, `${extractor.profilePromptVersion}.json`),
    `${JSON.stringify(summary, null, 2)}\n`,
    'utf8',
  );
  return passed === all.length ? 0 : 1;
}

process.exitCode = await main();
