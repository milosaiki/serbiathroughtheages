import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';
import { AppConfig } from '../../../shared/config/app-config.js';
import type { AdminIdentity } from '../domain/admin-user.js';
import { AccessTokenService, type IssuedToken } from '../domain/auth.ports.js';

const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
});

/** ADAPTER: HS256 JWTs (`sub` = admin id, `email`), lifetime JWT_TTL_SECONDS, no refresh tokens. */
@Injectable()
export class JwtAccessTokenService extends AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
  ) {
    super();
  }

  async issue(identity: AdminIdentity): Promise<IssuedToken> {
    const exp = Math.floor(Date.now() / 1000) + this.config.jwt.ttlSeconds;
    const token = await this.jwt.signAsync({
      sub: identity.id,
      email: identity.email,
      exp,
    });
    return { token, expiresAt: new Date(exp * 1000) };
  }

  async verify(token: string): Promise<AdminIdentity | null> {
    try {
      const payload =
        await this.jwt.verifyAsync<Record<string, unknown>>(token);
      const claims = claimsSchema.safeParse(payload);
      return claims.success
        ? { id: claims.data.sub, email: claims.data.email }
        : null;
    } catch {
      return null;
    }
  }
}
