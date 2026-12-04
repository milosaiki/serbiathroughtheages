import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AtlasModule } from './modules/atlas/atlas.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { WikiSyncModule } from './modules/wiki-sync/wiki-sync.module.js';
import { ConfigModule } from './shared/config/config.module.js';
import { ApiExceptionFilter } from './shared/http/api-exception.filter.js';
import { createSchemaValidationPipe } from './shared/http/schema-validation.js';
import { PrismaModule } from './shared/prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    AtlasModule,
    ContentModule,
    WikiSyncModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createSchemaValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
