import {
  isAllowedByRobots,
  MAX_ROBOTS_PATTERN_LENGTH,
  MAX_ROBOTS_RULES_PER_GROUP,
  patternMatches,
} from './robots.js';

const UA = 'SrbAtlasBot/1.0 (+https://example.org/bot)';

describe('isAllowedByRobots', () => {
  it('allows everything for an empty file', () => {
    expect(isAllowedByRobots('', UA, '/anything')).toBe(true);
  });

  it('honours Disallow for *', () => {
    const robots = 'User-agent: *\nDisallow: /private\n';
    expect(isAllowedByRobots(robots, UA, '/private/page')).toBe(false);
    expect(isAllowedByRobots(robots, UA, '/public')).toBe(true);
  });

  it('lets a group naming our product token override *', () => {
    const robots = [
      'User-agent: *',
      'Disallow: /',
      '',
      'User-agent: OtherBot',
      'User-agent: srbatlasbot',
      'Disallow: /drafts',
    ].join('\n');
    expect(isAllowedByRobots(robots, UA, '/history')).toBe(true);
    expect(isAllowedByRobots(robots, UA, '/drafts/x')).toBe(false);
    expect(isAllowedByRobots(robots, 'Mozilla/5.0', '/history')).toBe(false);
  });

  it('prefers the longer rule, and Allow on a tie', () => {
    const robots = [
      'User-agent: *',
      'Disallow: /wiki',
      'Allow: /wiki/History',
      'Disallow: /tie',
      'Allow: /tie',
    ].join('\n');
    expect(isAllowedByRobots(robots, UA, '/wiki/History_of_Serbia')).toBe(true);
    expect(isAllowedByRobots(robots, UA, '/wiki/Other')).toBe(false);
    expect(isAllowedByRobots(robots, UA, '/tie')).toBe(true);
  });

  it('supports * wildcards and the $ anchor', () => {
    const robots = [
      'User-agent: *',
      'Disallow: /*.pdf$',
      'Disallow: /search*q=',
    ].join('\n');
    expect(isAllowedByRobots(robots, UA, '/docs/file.pdf')).toBe(false);
    expect(isAllowedByRobots(robots, UA, '/docs/file.pdf?x=1')).toBe(true);
    expect(isAllowedByRobots(robots, UA, '/search?a=1&q=x')).toBe(false);
  });

  it('treats an empty Disallow as allowing everything, and ignores comments and other lines', () => {
    const robots = [
      '# comment',
      'User-agent: * # everyone',
      'Crawl-delay: 10',
      'Disallow:',
      'Sitemap: https://example.org/sitemap.xml',
    ].join('\n');
    expect(isAllowedByRobots(robots, UA, '/a')).toBe(true);
  });

  it('allows when no group applies', () => {
    expect(
      isAllowedByRobots('User-agent: OtherBot\nDisallow: /', UA, '/a'),
    ).toBe(true);
  });

  it('matches a pathological pattern against a 16 KB path in linear-ish time (no ReDoS)', () => {
    const robots = ['User-agent: *', 'Disallow: /*a*a*a*a*a*a*a*a*a*a*b'].join(
      '\n',
    );
    const path = `/${'a'.repeat(16 * 1024)}`;
    const started = performance.now();
    expect(isAllowedByRobots(robots, UA, path)).toBe(true);
    expect(performance.now() - started).toBeLessThan(50);
  });

  it('ignores rules longer than the pattern cap and rules past the per-group cap', () => {
    const long = `/${'x'.repeat(MAX_ROBOTS_PATTERN_LENGTH)}`;
    expect(
      isAllowedByRobots(
        ['User-agent: *', `Disallow: ${long}`].join('\n'),
        UA,
        long,
      ),
    ).toBe(true);
    const filler = Array.from(
      { length: MAX_ROBOTS_RULES_PER_GROUP },
      (_, i) => `Allow: /filler${i}`,
    );
    const robots = ['User-agent: *', ...filler, 'Disallow: /late'].join('\n');
    expect(isAllowedByRobots(robots, UA, '/late')).toBe(true);
  });

  it('matches only the first 2048 characters of the path', () => {
    const robots = ['User-agent: *', 'Disallow: /*tail$'].join('\n');
    expect(isAllowedByRobots(robots, UA, `/${'a'.repeat(4000)}tail`)).toBe(
      true,
    );
    expect(isAllowedByRobots(robots, UA, '/a-tail')).toBe(false);
  });
});

describe('patternMatches', () => {
  it.each([
    ['/', '/anything', true],
    ['/fish', '/fish.html', true],
    ['/fish', '/Fish', false],
    ['/fish*', '/fishheads/x', true],
    ['/*.php', '/folder/index.php?q=1', true],
    ['/*.php$', '/index.php', true],
    ['/*.php$', '/index.php5', false],
    ['/fish$', '/fish', true],
    ['/fish$', '/fishy', false],
    ['/a*b*c', '/aXXbYYc', true],
    ['/a*b*c', '/aXXcYYb', false],
    ['/a$b', '/a$b', true],
    ['/a.b', '/aXb', false],
    ['/*', '/', true],
  ])('%s vs %s → %s', (pattern, path, expected) => {
    expect(patternMatches(pattern, path)).toBe(expected);
  });
});
