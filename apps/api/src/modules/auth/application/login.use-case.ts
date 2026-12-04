import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AuthSession, LoginInput } from '@srb/contracts';
import { UnauthenticatedError } from '../../../shared/errors/domain-errors.js';
import { identityOf, normalizeEmail } from '../domain/admin-user.js';
import {
  AccessTokenService,
  AdminUserRepository,
  PasswordHasher,
} from '../domain/auth.ports.js';

export const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class LoginUseCase {
  /** Hash of a random secret, verified against when the email is unknown so timing matches. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly users: AdminUserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: AccessTokenService,
  ) {}

  async execute(input: LoginInput): Promise<AuthSession> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));
    if (!user) {
      await this.hasher.verify(input.password, await this.getDummyHash());
      throw new UnauthenticatedError(INVALID_CREDENTIALS);
    }
    if (!(await this.hasher.verify(input.password, user.passwordHash))) {
      throw new UnauthenticatedError(INVALID_CREDENTIALS);
    }

    const admin = identityOf(user);
    const issued = await this.tokens.issue(admin);
    return {
      accessToken: issued.token,
      expiresAt: issued.expiresAt.toISOString(),
      admin,
    };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash(randomBytes(32).toString('base64url'));
    return this.dummyHash;
  }
}
