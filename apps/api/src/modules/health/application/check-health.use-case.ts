import { Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '../../../shared/errors/domain-errors.js';
import { DatabaseProbe } from '../domain/database.probe.js';

export type Health = { status: 'ok' };

@Injectable()
export class CheckHealthUseCase {
  constructor(private readonly database: DatabaseProbe) {}

  async execute(): Promise<Health> {
    try {
      await this.database.ping();
    } catch {
      throw new ServiceUnavailableError('Database unavailable');
    }
    return { status: 'ok' };
  }
}
