import { Controller, Get } from '@nestjs/common';
import {
  CheckHealthUseCase,
  type Health,
} from '../application/check-health.use-case.js';

@Controller('health')
export class HealthController {
  constructor(private readonly checkHealth: CheckHealthUseCase) {}

  @Get()
  get(): Promise<Health> {
    return this.checkHealth.execute();
  }
}
