import { Module } from '@nestjs/common';
import { CheckHealthUseCase } from './application/check-health.use-case.js';
import { DatabaseProbe } from './domain/database.probe.js';
import { PrismaDatabaseProbe } from './infrastructure/prisma-database.probe.js';
import { HealthController } from './presentation/health.controller.js';

@Module({
  controllers: [HealthController],
  providers: [
    CheckHealthUseCase,
    { provide: DatabaseProbe, useClass: PrismaDatabaseProbe },
  ],
})
export class HealthModule {}
