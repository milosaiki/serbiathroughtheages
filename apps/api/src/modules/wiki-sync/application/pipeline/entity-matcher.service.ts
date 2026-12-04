import { Injectable } from '@nestjs/common';
import { linkFingerprint } from '../../domain/fingerprint.js';
import {
  isExactMatch,
  isLinkablePage,
  type MatchSubject,
  p31Conflicts,
  p31Fits,
  yearQualifierConflicts,
} from '../../domain/matching.js';
import type { NewSuggestion } from '../../domain/suggestion.js';
import {
  type EntityRef,
  refKey,
  wikipediaUrl,
} from '../../domain/sync-entity.js';
import {
  normalizeTitle,
  titleSimilarity,
} from '../../domain/title-normalization.js';
import type { ResolvedPage, WikidataFacts } from '../../domain/wiki-page.js';
import type { WikiLinkRecord } from '../ports/repositories.port.js';
import type { RunLookups } from '../run-lookups.js';

/** Article links this similar to a name are candidates (see titleSimilarity). */
export const MIN_CANDIDATE_SIMILARITY = 0.5;
const MAX_CANDIDATES = 6;
const MAX_LINK_SUGGESTIONS = 3;

export type Matchable = {
  readonly ref: EntityRef;
  readonly subject: MatchSubject;
};

export type MatchResult = {
  /** New auto-applied links (method exact). */
  readonly links: WikiLinkRecord[];
  readonly suggestions: NewSuggestion[];
  /** Unlinked records that found an exact page or at least one plausible candidate. */
  readonly matched: number;
};

type Option = {
  page: ResolvedPage;
  facts: WikidataFacts | null;
  score: number;
};

function candidateTitles(
  name: string,
  articleLinks: readonly string[],
): string[] {
  const similar = articleLinks
    .map((link) => ({ link, score: titleSimilarity(name, link) }))
    .filter((c) => c.score >= MIN_CANDIDATE_SIMILARITY)
    .sort((a, b) => b.score - a.score)
    .map((c) => c.link);
  return [...new Set([name, ...similar])].slice(0, MAX_CANDIDATES);
}

function distinctByTitle(options: readonly Option[]): Option[] {
  const seen = new Set<string>();
  return options.filter((o) => {
    const key = normalizeTitle(o.page.title);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function linkSuggestion(ref: EntityRef, option: Option): NewSuggestion {
  const url = wikipediaUrl(option.page.title);
  return {
    kind: 'link',
    origin: 'wikidata',
    entityType: ref.entityType,
    entityId: ref.entityId,
    proposal: {
      wikipediaTitle: option.page.title,
      wikidataId: option.page.wikidataId,
      url,
    },
    sourceUrl: url,
    evidence: null,
    fingerprint: linkFingerprint(
      ref.entityType,
      ref.entityId,
      option.page.title,
    ),
  };
}

type Decision = { item: Matchable; exact: Option | null; plausible: Option[] };

/**
 * Pipeline step 2. Records without a link are resolved to a page: candidates are the name plus
 * similar article links (redirects followed). Exact = title equals the name and P31 fits; it is
 * auto-applied unless two records (or an existing link) claim the same page. Everything else plausible
 * becomes a link suggestion. Records that already have a link (any method) are never re-matched.
 */
@Injectable()
export class EntityMatcher {
  async match(
    items: readonly Matchable[],
    existing: readonly WikiLinkRecord[],
    articleLinks: readonly string[],
    lookups: RunLookups,
  ): Promise<MatchResult> {
    const linked = new Set(existing.map((l) => refKey(l)));
    const unlinked = items.filter((item) => !linked.has(refKey(item.ref)));
    const candidates = new Map(
      unlinked.map((item) => [
        refKey(item.ref),
        candidateTitles(item.subject.name, articleLinks),
      ]),
    );

    const pages = await lookups.resolve([...candidates.values()].flat());
    const facts = await lookups.wikidata(
      [...pages.values()].map((p) => p.wikidataId),
    );

    const decisions = unlinked.map((item) =>
      this.decide(item, candidates.get(refKey(item.ref)) ?? [], pages, facts),
    );
    const claimed = this.claimedTitles(decisions, existing);

    const links: WikiLinkRecord[] = [];
    const suggestions: NewSuggestion[] = [];
    let matched = 0;
    for (const decision of decisions) {
      const { item, exact } = decision;
      const contested =
        exact !== null &&
        (claimed.get(
          `${item.ref.entityType}|${normalizeTitle(exact.page.title)}`,
        ) ?? 0) > 1;
      if (exact && !contested) {
        links.push({
          entityType: item.ref.entityType,
          entityId: item.ref.entityId,
          wikipediaTitle: exact.page.title,
          wikidataId: exact.page.wikidataId,
          method: 'exact',
          lastSyncedAt: null,
        });
        matched += 1;
        continue;
      }
      const plausible = distinctByTitle(
        exact ? [exact, ...decision.plausible] : decision.plausible,
      ).slice(0, MAX_LINK_SUGGESTIONS);
      if (plausible.length > 0) {
        matched += 1;
      }
      suggestions.push(
        ...plausible.map((option) => linkSuggestion(item.ref, option)),
      );
    }
    return { links, suggestions, matched };
  }

  private decide(
    item: Matchable,
    titles: readonly string[],
    pages: Map<string, ResolvedPage>,
    facts: Map<string, WikidataFacts>,
  ): Decision {
    const options: Option[] = titles.flatMap((title) => {
      const page = pages.get(title);
      if (!page || !isLinkablePage(page)) {
        return [];
      }
      const pageFacts =
        page.wikidataId === null ? null : (facts.get(page.wikidataId) ?? null);
      const score =
        title === item.subject.name
          ? 1
          : titleSimilarity(item.subject.name, title);
      return [{ page, facts: pageFacts, score }];
    });
    const exact = distinctByTitle(
      options.filter((o) => isExactMatch(item.subject, o.page, o.facts)),
    );
    const fits = (o: Option): number =>
      o.facts !== null && p31Fits(item.subject.kind, o.facts) ? 1 : 0;
    const plausible = distinctByTitle(
      options
        .filter(
          (o) =>
            !yearQualifierConflicts(o.page.title, item.subject.years) &&
            (o.facts === null || !p31Conflicts(item.subject.kind, o.facts)),
        )
        .sort((a, b) => fits(b) - fits(a) || b.score - a.score),
    );
    // Two different pages both "exact" is ambiguous: suggest both instead.
    return { item, exact: exact.length === 1 ? exact[0] : null, plausible };
  }

  /** How many records (new exact matches plus existing links) claim each page, per entity type. */
  private claimedTitles(
    decisions: readonly Decision[],
    existing: readonly WikiLinkRecord[],
  ): Map<string, number> {
    const counts = new Map<string, number>();
    const bump = (key: string): void => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    };
    existing.forEach((l) =>
      bump(`${l.entityType}|${normalizeTitle(l.wikipediaTitle)}`),
    );
    decisions.forEach((d) => {
      if (d.exact) {
        bump(`${d.item.ref.entityType}|${normalizeTitle(d.exact.page.title)}`);
      }
    });
    return counts;
  }
}
