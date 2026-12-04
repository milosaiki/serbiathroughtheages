import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  type AdminIdentity,
  type AuthSession,
  type LoginInput,
  loginSchema,
} from '@srb/contracts';
import { GetCurrentAdminUseCase } from '../application/get-current-admin.use-case.js';
import { LoginUseCase } from '../application/login.use-case.js';
import { CurrentAdmin, JwtAuthGuard } from './jwt-auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly login: LoginUseCase,
    private readonly currentAdmin: GetCurrentAdminUseCase,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  signIn(
    @Body({ schema: loginSchema }) body: LoginInput,
  ): Promise<AuthSession> {
    return this.login.execute(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentAdmin() admin: AdminIdentity): Promise<AdminIdentity> {
    return this.currentAdmin.execute(admin.id);
  }
}
