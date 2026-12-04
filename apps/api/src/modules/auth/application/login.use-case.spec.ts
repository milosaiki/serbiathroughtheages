import type { AdminIdentity } from '@srb/contracts';
import { InMemoryAdminUserRepository } from '../../../../test/support/fakes.js';
import { UnauthenticatedError } from '../../../shared/errors/domain-errors.js';
import { AccessTokenService, type IssuedToken } from '../domain/auth.ports.js';
import { ScryptPasswordHasher } from '../infrastructure/scrypt-password.hasher.js';
import { INVALID_CREDENTIALS, LoginUseCase } from './login.use-case.js';

class FakeTokens extends AccessTokenService {
  issue(identity: AdminIdentity): Promise<IssuedToken> {
    return Promise.resolve({
      token: `token-for-${identity.id}`,
      expiresAt: new Date('2030-01-01T00:00:00Z'),
    });
  }

  verify(): Promise<AdminIdentity | null> {
    return Promise.resolve(null);
  }
}

async function setup() {
  const hasher = new ScryptPasswordHasher({
    logN: 10,
    r: 8,
    p: 1,
    keyLength: 64,
    saltLength: 16,
  });
  const passwordHash = await hasher.hash('s3cret-passphrase');
  const users = new InMemoryAdminUserRepository([
    { id: 'admin-1', email: 'admin@example.com', passwordHash },
  ]);
  const verify = vi.spyOn(hasher, 'verify');
  return { login: new LoginUseCase(users, hasher, new FakeTokens()), verify };
}

describe('LoginUseCase', () => {
  it('returns a session for valid credentials, normalizing the email', async () => {
    const { login } = await setup();
    const session = await login.execute({
      email: '  Admin@Example.com ',
      password: 's3cret-passphrase',
    });
    expect(session).toEqual({
      accessToken: 'token-for-admin-1',
      expiresAt: '2030-01-01T00:00:00.000Z',
      admin: { id: 'admin-1', email: 'admin@example.com' },
    });
  });

  it('rejects a wrong password with the generic message', async () => {
    const { login } = await setup();
    await expect(
      login.execute({ email: 'admin@example.com', password: 'nope' }),
    ).rejects.toThrow(new UnauthenticatedError(INVALID_CREDENTIALS));
  });

  it('still runs a hash comparison for an unknown email, with the same message', async () => {
    const { login, verify } = await setup();
    await expect(
      login.execute({ email: 'ghost@example.com', password: 'whatever' }),
    ).rejects.toThrow(new UnauthenticatedError(INVALID_CREDENTIALS));
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]?.[1]).toMatch(/^scrypt\$/);
  });
});
