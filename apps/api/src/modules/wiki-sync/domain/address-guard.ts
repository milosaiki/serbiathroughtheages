// SSRF guard for admin-supplied source URLs: which URLs and resolved addresses the api may connect to.
// The api runs next to Postgres and other internal services, so anything that is not a public
// unicast address is refused. Pure functions; the web client applies them to every hop and every
// resolved address (including at connect time, so DNS rebinding cannot slip past).

import { isIP } from 'node:net';

type Ipv4Range = readonly [base: number, prefix: number];

function ipv4(a: number, b: number, c: number, d: number): number {
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}

const BLOCKED_IPV4: readonly Ipv4Range[] = [
  [ipv4(0, 0, 0, 0), 8], // "this network"
  [ipv4(10, 0, 0, 0), 8], // RFC 1918
  [ipv4(100, 64, 0, 0), 10], // CGNAT
  [ipv4(127, 0, 0, 0), 8], // loopback
  [ipv4(169, 254, 0, 0), 16], // link-local, incl. cloud metadata 169.254.169.254
  [ipv4(172, 16, 0, 0), 12], // RFC 1918
  [ipv4(192, 0, 0, 0), 24], // IETF protocol assignments
  [ipv4(192, 0, 2, 0), 24], // TEST-NET-1
  [ipv4(192, 168, 0, 0), 16], // RFC 1918
  [ipv4(198, 18, 0, 0), 15], // benchmarking
  [ipv4(198, 51, 100, 0), 24], // TEST-NET-2
  [ipv4(203, 0, 113, 0), 24], // TEST-NET-3
  [ipv4(224, 0, 0, 0), 4], // multicast
  [ipv4(240, 0, 0, 0), 4], // reserved, incl. broadcast 255.255.255.255
];

function inRange(value: number, [base, prefix]: Ipv4Range): boolean {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (value & mask) >>> 0 === base;
}

function parseIpv4(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) {
    return null;
  }
  const octets = parts.map(Number);
  if (octets.some((o) => o > 255)) {
    return null;
  }
  return ipv4(octets[0], octets[1], octets[2], octets[3]);
}

function isPublicIpv4(value: number): boolean {
  return !BLOCKED_IPV4.some((range) => inRange(value, range));
}

/** Eight 16-bit groups; handles "::" and a dotted IPv4 tail. Assumes `isIP(ip) === 6`. */
function parseIpv6(ip: string): number[] | null {
  let text = ip;
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (dotted) {
    const v4 = parseIpv4(dotted[1]);
    if (v4 === null) {
      return null;
    }
    text = `${text.slice(0, dotted.index)}${(v4 >>> 16).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) {
    return null;
  }
  const head = halves[0] === '' ? [] : halves[0].split(':');
  const tail =
    halves.length === 2 && halves[1] !== '' ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) {
    return null;
  }
  const groups = [
    ...head,
    ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'),
    ...tail,
  ].map((g) => Number.parseInt(g, 16));
  return groups.some((g) => Number.isNaN(g) || g > 0xffff) ? null : groups;
}

function embeddedIpv4(high: number, low: number): number {
  return ((high << 16) | low) >>> 0;
}

function allZero(groups: readonly number[]): boolean {
  return groups.every((g) => g === 0);
}

function isPublicIpv6(groups: readonly number[]): boolean {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  // IPv4-mapped ::ffff:a.b.c.d, IPv4-translated ::ffff:0:a.b.c.d, IPv4-compatible ::a.b.c.d
  // (the last also covers :: and ::1, as 0.0.0.0 and 0.0.0.1): only as public as the IPv4 inside.
  if (allZero([g0, g1, g2, g3, g4]) && (g5 === 0xffff || g5 === 0)) {
    return isPublicIpv4(embeddedIpv4(g6, g7));
  }
  if (allZero([g0, g1, g2, g3]) && g4 === 0xffff && g5 === 0) {
    return isPublicIpv4(embeddedIpv4(g6, g7));
  }
  // Only global unicast (2000::/3) is public. This also refuses fc00::/7 (ULA), fe80::/10
  // (link-local), fec0::/10, ff00::/8 (multicast), 100::/64 and 64:ff9b::/96 (NAT64, which would
  // reach IPv4 addresses through a translator, possibly internal ones).
  if ((g0 & 0xe000) !== 0x2000) {
    return false;
  }
  if (g0 === 0x2001 && g1 < 0x0200) {
    return false; // 2001::/23 IETF assignments: Teredo, ORCHID, AMT, benchmarking …
  }
  if (g0 === 0x2001 && g1 === 0x0db8) {
    return false; // documentation
  }
  if (g0 === 0x3fff && g1 < 0x1000) {
    return false; // 3fff::/20 documentation (RFC 9637)
  }
  if (g0 === 0x2002) {
    return isPublicIpv4(embeddedIpv4(g1, g2)); // 6to4 carries an IPv4 address
  }
  return true;
}

/** True only for a syntactically valid, public unicast IPv4 or IPv6 address. */
export function isPublicAddress(ip: string): boolean {
  const address = ip.split('%')[0]; // drop an IPv6 zone id ("fe80::1%eth0")
  const version = isIP(address);
  if (version === 4) {
    const value = parseIpv4(address);
    return value !== null && isPublicIpv4(value);
  }
  if (version === 6) {
    const groups = parseIpv6(address.toLowerCase());
    return groups !== null && isPublicIpv6(groups);
  }
  return false;
}

const LOCAL_SUFFIXES = ['.localhost', '.local', '.internal'];

/** Why this URL may not be fetched, or null when it may (before DNS: resolved addresses are checked separately). */
export function checkUrl(url: URL): string | null {
  if (url.protocol !== 'https:') {
    return 'only https URLs are allowed';
  }
  if (url.port !== '' && url.port !== '443') {
    return 'only the default https port is allowed';
  }
  if (url.username !== '' || url.password !== '') {
    return 'URLs with credentials are not allowed';
  }
  // Every trailing dot: "localhost.." resolves like "localhost" on some resolvers.
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (host === '') {
    return 'the URL has no host';
  }
  if (host === 'localhost' || LOCAL_SUFFIXES.some((s) => host.endsWith(s))) {
    return 'local host names are not allowed';
  }
  const literal = host.startsWith('[') ? host.slice(1, -1) : host;
  if (isIP(literal) !== 0 && !isPublicAddress(literal)) {
    return 'private or reserved addresses are not allowed';
  }
  return null;
}
