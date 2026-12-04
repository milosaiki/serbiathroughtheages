import { checkUrl, isPublicAddress } from './address-guard.js';

describe('isPublicAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '100.64.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '198.18.0.1',
    '203.0.113.7',
    '::1',
    '::',
    'fc00::1',
    'fd12::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '2001:db8::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::FFFF:10.0.0.1',
    '::127.0.0.1',
    '64:ff9b::a00:1',
    '2002:a00:1::1',
    'not-an-ip',
    '',
  ])('blocks %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it.each([
    '8.8.8.8',
    '172.32.0.1',
    '1.1.1.1',
    '2606:4700::1111',
    '2a00:1450:4001:80b::200e',
    '::ffff:8.8.8.8',
  ])('allows %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });
});

describe('checkUrl', () => {
  it.each([
    ['http://example.com', 'only https URLs are allowed'],
    ['https://example.com:8443/', 'only the default https port is allowed'],
    ['https://u:p@example.com/', 'URLs with credentials are not allowed'],
    ['https://localhost/', 'local host names are not allowed'],
    ['https://api.localhost/', 'local host names are not allowed'],
    ['https://printer.local./', 'local host names are not allowed'],
    ['https://db.internal/', 'local host names are not allowed'],
    ['https://localhost../', 'local host names are not allowed'],
    ['https://printer.local.../', 'local host names are not allowed'],
    ['https://db.internal../x', 'local host names are not allowed'],
    ['https://[::1]/', 'private or reserved addresses are not allowed'],
    ['https://10.0.0.1/', 'private or reserved addresses are not allowed'],
    ['https://2130706433/', 'private or reserved addresses are not allowed'], // 127.0.0.1 as one number
    ['file:///etc/passwd', 'only https URLs are allowed'],
  ])('rejects %s', (url, reason) => {
    expect(checkUrl(new URL(url))).toBe(reason);
  });

  it.each([
    'https://example.com/a?b',
    'https://example.com:443/',
    'https://8.8.8.8/',
  ])('accepts %s', (url) => {
    expect(checkUrl(new URL(url))).toBeNull();
  });
});
