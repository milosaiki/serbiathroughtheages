import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AdminIdentity } from '@srb/contracts';
import type { Request } from 'express';
import { AccessTokenService } from '../domain/auth.ports.js';

type AuthenticatedRequest = Request & { admin?: AdminIdentity };

function bearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token;
}

/** Requires a valid bearer token and attaches the admin identity to the request. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: AccessTokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const identity = await this.tokens.verify(token);
    if (!identity) {
      throw new UnauthorizedException('Invalid or expired token');
    }
    request.admin = identity;
    return true;
  }
}

/** The identity JwtAuthGuard attached. Only valid on guarded routes. */
export const CurrentAdmin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AdminIdentity => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.admin) {
      throw new UnauthorizedException('Missing bearer token');
    }
    return request.admin;
  },
);
