import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppConfig } from '../../shared/config/app-config.js';
import { GetCurrentAdminUseCase } from './application/get-current-admin.use-case.js';
import { LoginUseCase } from './application/login.use-case.js';
import {
  AccessTokenService,
  AdminUserRepository,
  PasswordHasher,
} from './domain/auth.ports.js';
import { JwtAccessTokenService } from './infrastructure/jwt-access-token.service.js';
import { PrismaAdminUserRepository } from './infrastructure/prisma-admin-user.repository.js';
import { ScryptPasswordHasher } from './infrastructure/scrypt-password.hasher.js';
import { AuthController } from './presentation/auth.controller.js';
import { JwtAuthGuard } from './presentation/jwt-auth.guard.js';

export const LOGIN_THROTTLE = { ttl: 60_000, limit: 5 } as const;

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        secret: config.jwt.secret,
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    // Only applied where ThrottlerGuard is used, i.e. POST /v1/auth/login. Tracked per client IP.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'login', ...LOGIN_THROTTLE }],
      errorMessage: 'Too many login attempts, try again in a minute',
    }),
  ],
  controllers: [AuthController],
  providers: [
    LoginUseCase,
    GetCurrentAdminUseCase,
    JwtAuthGuard,
    { provide: AdminUserRepository, useClass: PrismaAdminUserRepository },
    {
      provide: PasswordHasher,
      useFactory: (): PasswordHasher => new ScryptPasswordHasher(),
    },
    { provide: AccessTokenService, useClass: JwtAccessTokenService },
  ],
  exports: [JwtAuthGuard, AccessTokenService],
})
export class AuthModule {}
