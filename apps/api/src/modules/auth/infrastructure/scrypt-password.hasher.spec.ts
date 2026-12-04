import { ScryptPasswordHasher } from './scrypt-password.hasher.js';

// Low cost keeps the suite fast; the format and code path are the same as the production default.
const hasher = new ScryptPasswordHasher({
  logN: 10,
  r: 8,
  p: 1,
  keyLength: 64,
  saltLength: 16,
});

describe('ScryptPasswordHasher', () => {
  it('produces a self-describing hash that verifies', async () => {
    const hash = await hasher.hash('correct horse battery staple');
    expect(hash).toMatch(
      /^scrypt\$ln=10,r=8,p=1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/,
    );
    await expect(
      hasher.verify('correct horse battery staple', hash),
    ).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash('correct horse battery staple');
    await expect(
      hasher.verify('Correct horse battery staple', hash),
    ).resolves.toBe(false);
  });

  it('uses a fresh random salt per hash', async () => {
    const [a, b] = await Promise.all([
      hasher.hash('same'),
      hasher.hash('same'),
    ]);
    expect(a).not.toBe(b);
  });

  it('verifies with the parameters stored in the hash, not its own', async () => {
    const hash = await hasher.hash('portable');
    const stronger = new ScryptPasswordHasher({
      logN: 11,
      r: 8,
      p: 1,
      keyLength: 32,
      saltLength: 16,
    });
    await expect(stronger.verify('portable', hash)).resolves.toBe(true);
  });

  it('returns false for malformed or out-of-bounds hashes instead of throwing', async () => {
    const hash = await hasher.hash('pw');
    await expect(hasher.verify('pw', 'not-a-hash')).resolves.toBe(false);
    await expect(
      hasher.verify('pw', hash.replace('ln=10', 'ln=30')),
    ).resolves.toBe(false);
    await expect(
      hasher.verify('pw', 'scrypt$ln=10,r=8,p=1$c2FsdA$c2hvcnQ'),
    ).resolves.toBe(false);
  });
});
