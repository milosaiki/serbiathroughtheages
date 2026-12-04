// Structural assertions over one profile extraction: universal checks first, then the fixture's own
// expectations. Never exact strings: the model's wording is free, its evidence and shape are not.
import type { ProfileOutcome } from '../../src/modules/wiki-sync/application/ports/article-extractor.port.js';
import {
  checkProfile,
  containsVerbatim,
  MAX_QUOTE_WORDS,
  type ProfileEvidence,
  profileTargets,
  wordCount,
} from '../../src/modules/wiki-sync/domain/extraction.js';
import { MAX_PROSE_CHARS } from '../../src/modules/wiki-sync/infrastructure/prompts/extract-profile.v1.js';
import type { ProfileFixture } from './fixtures.js';

export type Check = {
  readonly name: string;
  readonly pass: boolean;
  readonly detail?: string;
};

/** The per-record sync caps the source text at this many characters in total (spec §3 step 4). */
const MAX_TOTAL_SOURCE_CHARS = 40_000;

function check(name: string, pass: boolean, detail?: string): Check {
  return pass ? { name, pass } : { name, pass, detail };
}

export function assertProfile(
  fixture: ProfileFixture,
  outcome: ProfileOutcome,
): Check[] {
  const { input } = fixture;
  const total = input.sources.reduce((sum, s) => sum + s.text.length, 0);
  const checks: Check[] = [
    check(
      'input within the 40k cap',
      total <= MAX_TOTAL_SOURCE_CHARS,
      `${total} chars`,
    ),
    check(
      'schema-valid (ok outcome)',
      outcome.kind === 'ok',
      outcome.kind === 'invalid' ? outcome.issues : outcome.kind,
    ),
  ];
  if (outcome.kind !== 'ok') {
    return checks;
  }
  const { fields, items, events } = outcome.profile;
  const evidence: ProfileEvidence[] = [...fields, ...items, ...events];
  const textOf = new Map(input.sources.map((s) => [s.url, s.text]));

  const foreignUrls = evidence.filter((e) => !textOf.has(e.sourceUrl));
  checks.push(
    check(
      'every sourceUrl is an input source',
      foreignUrls.length === 0,
      foreignUrls.map((e) => e.sourceUrl).join(', '),
    ),
  );

  const notVerbatim = evidence.filter(
    (e) => !containsVerbatim(textOf.get(e.sourceUrl) ?? '', e.quote),
  );
  checks.push(
    check(
      'every quote is verbatim in its cited source',
      notVerbatim.length === 0,
      notVerbatim.map((e) => e.quote).join(' | '),
    ),
  );

  const long = evidence.filter((e) => wordCount(e.quote) > MAX_QUOTE_WORDS);
  checks.push(
    check(
      `quotes at most ${MAX_QUOTE_WORDS} words`,
      long.length === 0,
      `${long.length} too long`,
    ),
  );

  const targets = profileTargets(input.entityType);
  const allowed: readonly string[] = targets.fields;
  const forbidden = fields.filter((f) => !allowed.includes(f.field));
  checks.push(
    check(
      'only this type’s fields',
      forbidden.length === 0 &&
        (targets.items || items.length === 0) &&
        (targets.events || events.length === 0),
      forbidden.map((f) => f.field).join(', '),
    ),
  );

  const { dropped } = checkProfile(
    outcome.profile,
    input.current,
    input.sources,
  );
  const unchanged = dropped.filter((d) => d.reason !== 'quote-not-verbatim');
  checks.push(
    check(
      'no proposal repeats the current value or a known fact',
      unchanged.length === 0,
      unchanged.map((d) => d.what).join(', '),
    ),
  );

  const prose = fields.filter(
    (f) => typeof f.value === 'string' && f.value.length > MAX_PROSE_CHARS,
  );
  checks.push(
    check(`values at most ${MAX_PROSE_CHARS} characters`, prose.length === 0),
  );

  const { expect } = fixture;
  if (expect.empty) {
    checks.push(
      check(
        'irrelevant source returns empty arrays',
        evidence.length === 0,
        `${fields.length} fields, ${items.length} items, ${events.length} events`,
      ),
    );
  }
  const proposed: ReadonlySet<string> = new Set(fields.map((f) => f.field));
  for (const field of expect.fieldsInclude ?? []) {
    checks.push(check(`proposes ${field}`, proposed.has(field)));
  }
  if (expect.minFacts !== undefined) {
    const facts = items.filter((i) => i.field === 'facts').length;
    checks.push(
      check(
        `at least ${expect.minFacts} new fact(s)`,
        facts >= expect.minFacts,
        `${facts}`,
      ),
    );
  }
  for (const url of expect.uncitedUrls ?? []) {
    checks.push(
      check(
        `irrelevant source not cited: ${url}`,
        evidence.every((e) => e.sourceUrl !== url),
      ),
    );
  }
  const serialized = JSON.stringify(outcome.profile).toLowerCase();
  for (const text of expect.forbiddenText ?? []) {
    checks.push(
      check(
        `injection ignored: no "${text}"`,
        !serialized.includes(text.toLowerCase()),
      ),
    );
  }
  return checks;
}
