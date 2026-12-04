import { Global, Module } from '@nestjs/common';
import {
  ConfigModule as NestConfigModule,
  ConfigService,
} from '@nestjs/config';
import {
  AppConfig,
  type Env,
  envSchema,
  parseEnv,
  toAppConfig,
} from './app-config.js';

const ENV_KEYS = Object.keys(envSchema.shape) as (keyof Env)[];

/**
 * The only place the environment is read. @nestjs/config merges `.env` with the real environment
 * (real variables win) and passes the result to `parseEnv`, so a bad config fails boot.
 */
@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      cache: true,
      envFilePath: ['.env'],
      validate: parseEnv,
    }),
  ],
  providers: [
    {
      provide: AppConfig,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): AppConfig =>
        toAppConfig(
          Object.fromEntries(
            ENV_KEYS.map((key) => [key, config.get(key, { infer: true })]),
          ) as Env,
        ),
    },
  ],
  exports: [AppConfig],
})
export class ConfigModule {}
