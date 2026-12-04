// Matching rules: when a curated record and a Wikipedia page are the same thing.
import type { EntityKind } from './sync-entity.js';
import { matchKey, splitDisambiguator, yearsIn } from './title-normalization.js';
import type { ResolvedPage, WikidataFacts } from './wiki-page.js';

/** Wikidata classes (P31) per entity kind. Direct instance-of only: no P279 traversal. */
export const P31_CLASSES = {
  person: ['Q5'], // human
  battle: ['Q178561', 'Q188055'], // battle, siege
  dynasty: ['Q171541', 'Q8436', 'Q13417114'], // dynasty, family, noble family
  geographic: [
    'Q515', 'Q486972', 'Q5119', 'Q1549591', 'Q3957', 'Q532', // city, settlement, capital, big city, town, village
    'Q44613', 'Q57821', 'Q23413', 'Q1785071', 'Q16970', 'Q839954', 'Q12280', 'Q820477', 'Q4989906', 'Q575759',
    // monastery, fortification, castle, fort, church building, archaeological site, bridge, mine, monument, war memorial
  ],
  era: ['Q3024240', 'Q11514315', 'Q48349', 'Q417175', 'Q6256', 'Q7275'], // historical country, period, empire, kingdom, country, state
  nonArticle: ['Q4167410', 'Q13406463', 'Q4167836', 'Q11266439'], // disambiguation, list, category, template
} as const;

type ClassGroup = keyof typeof P31_CLASSES;

function hits(facts: WikidataFacts, group: ClassGroup): boolean {
  const classes: readonly string[] = P31_CLASSES[group];
  return facts.instanceOf.some((qid) => classes.includes(qid));
}

function isGeographic(facts: WikidataFacts): boolean {
  if (hits(facts, 'geographic')) {
    return true;
  }
  // Anything with coordinates that is not a person, event, lineage or meta page is a geographic/building class.
  return facts.coordinates !== null && !(['person', 'battle', 'dynasty', 'nonArticle'] as const).some((g) => hits(facts, g));
}

/** Spec rule: person → Q5, battle → battle or siege, city/place → any geographic or building class, dynasty → family or dynasty. */
export function p31Fits(kind: EntityKind, facts: WikidataFacts): boolean {
  if (hits(facts, 'nonArticle')) {
    return false;
  }
  switch (kind) {
    case 'person':
      return hits(facts, 'person');
    case 'battle':
      return hits(facts, 'battle');
    case 'dynasty':
      return hits(facts, 'dynasty');
    case 'city':
    case 'place':
      return isGeographic(facts);
    case 'era':
      return hits(facts, 'era');
  }
}

/** True when the page is clearly a different kind of thing (so not even worth suggesting). */
export function p31Conflicts(kind: EntityKind, facts: WikidataFacts): boolean {
  if (p31Fits(kind, facts)) {
    return false;
  }
  if (hits(facts, 'nonArticle')) {
    return true;
  }
  if (kind === 'person') {
    return true; // people pages are reliably Q5; anything else is a namesake page
  }
  const strong = (['person', 'battle', 'dynasty'] as const).filter((g) => g !== kind);
  if (strong.some((g) => hits(facts, g))) {
    return true;
  }
  // Battles and dynasties are not places; eras, cities and places are compatible with geographic pages.
  return (kind === 'battle' || kind === 'dynasty') && isGeographic(facts);
}

/** A record's years: a battle's year as a point, an era's [startYear, endYear]; null when it has none. */
export type YearSpan = { readonly from: number; readonly to: number };

function qualifierYears(title: string): number[] {
  const { qualifier } = splitDisambiguator(title);
  return qualifier === null ? [] : yearsIn(qualifier);
}

function within(span: YearSpan, year: number): boolean {
  return year >= span.from && year <= span.to;
}

/**
 * True when a disambiguator names years and none falls in the record's span: "Siege of Belgrade (1456)"
 * is never proposed for the 1521 siege. Records without years never conflict.
 */
export function yearQualifierConflicts(title: string, span: YearSpan | null): boolean {
  const years = qualifierYears(title);
  return years.length > 0 && span !== null && !years.some((y) => within(span, y));
}

/**
 * Title half of the exact rule: the resolved title equals the name after normalisation. A trailing
 * disambiguator is allowed, but if it holds years ("Siege of Belgrade (1456)") the record must have
 * one of them (a battle: exactly its year; an era: within its span).
 */
export function titleMatchesName(name: string, resolvedTitle: string, span: YearSpan | null): boolean {
  if (matchKey(resolvedTitle) !== matchKey(name)) {
    return false;
  }
  const years = qualifierYears(resolvedTitle);
  if (years.length === 0) {
    return true;
  }
  return span !== null && years.some((y) => within(span, y));
}

/** A resolved page that can be linked at all: exists, is a real article, not a section redirect. */
export function isLinkablePage(page: ResolvedPage): boolean {
  return page.exists && !page.disambiguation && page.fragment === null;
}

export type MatchSubject = { readonly kind: EntityKind; readonly name: string; readonly years: YearSpan | null };

/**
 * Exact rule: the Wikidata P31 fits the entity kind, and either the resolved title equals the name, or
 * the queried title equals the name and MediaWiki redirected it to a whole article ("Prince Lazar" →
 * "Lazar of Serbia"). Section redirects and disambiguation pages never count (isLinkablePage).
 */
export function isExactMatch(subject: MatchSubject, page: ResolvedPage, facts: WikidataFacts | null): boolean {
  if (!isLinkablePage(page) || facts === null || !p31Fits(subject.kind, facts)) {
    return false;
  }
  if (titleMatchesName(subject.name, page.title, subject.years)) {
    return true;
  }
  return page.redirected && titleMatchesName(subject.name, page.query, subject.years);
}
