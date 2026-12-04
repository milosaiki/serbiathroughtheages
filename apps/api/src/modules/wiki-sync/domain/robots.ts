// robots.txt (RFC 9309) evaluation for one user agent and path. Pure; fetching and caching live
// in the web client. The file is remote (untrusted) and the path is attacker-influenced via
// redirects, so matching is a linear glob (no RegExp built from the file) and everything is capped.

/** A rule longer than this is ignored. */
export const MAX_ROBOTS_PATTERN_LENGTH = 512;
/** Rules past this many in one group are ignored. */
export const MAX_ROBOTS_RULES_PER_GROUP = 500;
/** The path is truncated to this many characters for matching. */
export const MAX_ROBOTS_PATH_LENGTH = 2048;

type Rule = { readonly allow: boolean; readonly pattern: string };

type Group = { readonly agents: string[]; readonly rules: Rule[] };

function parseGroups(robotsTxt: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let collectingAgents = false;
  for (const rawLine of robotsTxt.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) {
      continue;
    }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      // Consecutive User-agent lines share one group; one after rules starts a new group.
      if (!collectingAgents || current === null) {
        current = { agents: [], rules: [] };
        groups.push(current);
        collectingAgents = true;
      }
      current.agents.push(value.toLowerCase());
      continue;
    }
    if (key === 'allow' || key === 'disallow') {
      collectingAgents = false;
      // An empty pattern matches nothing ("Disallow:" allows everything).
      if (
        current !== null &&
        value !== '' &&
        value.length <= MAX_ROBOTS_PATTERN_LENGTH &&
        current.rules.length < MAX_ROBOTS_RULES_PER_GROUP
      ) {
        current.rules.push({ allow: key === 'allow', pattern: value });
      }
    }
    // Other lines (Sitemap, Crawl-delay …) neither end a group nor add rules.
  }
  return groups;
}

/** The product token of a User-Agent header: "SrbBot/1.0 (+https://…)" → "srbbot". */
function productToken(userAgent: string): string {
  return userAgent.trim().split(/[/\s]/)[0].toLowerCase();
}

/**
 * RFC 9309 matching: `*` is any run of characters, a trailing `$` anchors the end, and anything else
 * is literal. Without `$` the pattern only has to match a prefix of the path. Two pointers with
 * backtracking to the last `*` only: O(pattern × path) in the worst case, never exponential.
 */
export function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  // Unanchored = an implicit trailing `*`.
  const glob = anchored ? pattern.slice(0, -1) : `${pattern}*`;
  let p = 0;
  let s = 0;
  let star = -1;
  let resume = 0;
  while (s < path.length) {
    if (p < glob.length && glob[p] === '*') {
      star = p;
      resume = s;
      p += 1;
    } else if (p < glob.length && glob[p] === path[s]) {
      p += 1;
      s += 1;
    } else if (star >= 0) {
      p = star + 1;
      resume += 1;
      s = resume;
    } else {
      return false;
    }
  }
  while (p < glob.length && glob[p] === '*') {
    p += 1;
  }
  return p === glob.length;
}

/**
 * Whether `path` (pathname plus query) may be fetched by `userAgent`. The groups naming our
 * product token apply, else the `*` groups; the longest matching rule wins and Allow wins ties.
 */
export function isAllowedByRobots(
  robotsTxt: string,
  userAgent: string,
  path: string,
): boolean {
  const groups = parseGroups(robotsTxt);
  const target = path.slice(0, MAX_ROBOTS_PATH_LENGTH);
  const product = productToken(userAgent);
  const specific = groups.filter((g) =>
    g.agents.some(
      (agent) => agent !== '*' && agent !== '' && product.includes(agent),
    ),
  );
  const applicable =
    specific.length > 0
      ? specific
      : groups.filter((g) => g.agents.includes('*'));
  let best: Rule | null = null;
  for (const rule of applicable.flatMap((g) => g.rules)) {
    if (!patternMatches(rule.pattern, target)) {
      continue;
    }
    const longer = best === null || rule.pattern.length > best.pattern.length;
    const tieAllow =
      best !== null &&
      rule.pattern.length === best.pattern.length &&
      rule.allow;
    if (longer || tieAllow) {
      best = rule;
    }
  }
  return best === null || best.allow;
}
