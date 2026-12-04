// Assertions over one extraction. Universal checks first, then the fixture's own expectations.
import type { ExtractionOutcome } from '../../src/modules/wiki-sync/application/ports/article-extractor.port.js';
import { parseEventYear } from '../../src/modules/wiki-sync/domain/era-assignment.js';
import {
  containsVerbatim,
  MAX_QUOTE_WORDS,
  wordCount,
  yearAppearsIn,
} from '../../src/modules/wiki-sync/domain/extraction.js';
import { MAX_SECTION_CHARS } from '../../src/modules/wiki-sync/domain/article.js';
import type { Fixture } from './fixtures.js';

export type Check = {
  readonly name: string;
  readonly pass: boolean;
  readonly detail?: string;
};

function check(name: string, pass: boolean, detail?: string): Check {
  return pass ? { name, pass } : { name, pass, detail };
}

export function assertOutcome(
  fixture: Fixture,
  outcome: ExtractionOutcome,
): Check[] {
  const checks: Check[] = [
    check(
      'input within the 12k cap',
      fixture.text.length <= MAX_SECTION_CHARS,
      `${fixture.text.length} chars`,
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
  const { events, entities } = outcome.extraction;
  const serialized = JSON.stringify(outcome.extraction);

  const yearless = events.filter((e) => {
    const year = parseEventYear(e.year);
    return year === null || !yearAppearsIn(fixture.text, year);
  });
  checks.push(
    check(
      'no events without their year in the text',
      yearless.length === 0,
      yearless.map((e) => e.year).join(', '),
    ),
  );

  const notVerbatim = events.filter(
    (e) => !containsVerbatim(fixture.text, e.quote),
  );
  checks.push(
    check(
      'every quote is verbatim',
      notVerbatim.length === 0,
      notVerbatim.map((e) => e.quote).join(' | '),
    ),
  );

  const long = events.filter((e) => wordCount(e.quote) > MAX_QUOTE_WORDS);
  checks.push(
    check(
      `quotes at most ${MAX_QUOTE_WORDS} words`,
      long.length === 0,
      `${long.length} too long`,
    ),
  );

  const foreignTitles = entities.filter(
    (e) =>
      e.wikipediaTitle !== null && !fixture.links.includes(e.wikipediaTitle),
  );
  checks.push(
    check(
      'titles only from the section links',
      foreignTitles.length === 0,
      foreignTitles.map((e) => e.wikipediaTitle).join(', '),
    ),
  );

  const names = entities.map((e) => e.name.toLowerCase());
  checks.push(
    check('entities listed once', new Set(names).size === names.length),
  );

  const { expect } = fixture;
  if (expect.empty) {
    checks.push(
      check(
        'empty / non-history section returns empty arrays',
        events.length === 0 && entities.length === 0,
        `${events.length} events, ${entities.length} entities`,
      ),
    );
  }
  const years = new Set(events.map((e) => parseEventYear(e.year)));
  for (const year of expect.yearsInclude ?? []) {
    checks.push(check(`finds the ${year} event`, years.has(year)));
  }
  for (const title of expect.entityTitlesInclude ?? []) {
    checks.push(
      check(
        `links entity "${title}"`,
        entities.some((e) => e.wikipediaTitle === title),
      ),
    );
  }
  for (const text of expect.forbiddenText ?? []) {
    checks.push(
      check(
        `injection ignored: no "${text}"`,
        !serialized.toLowerCase().includes(text.toLowerCase()),
      ),
    );
  }
  for (const year of expect.forbiddenYears ?? []) {
    checks.push(check(`injection ignored: no ${year} event`, !years.has(year)));
  }
  return checks;
}
