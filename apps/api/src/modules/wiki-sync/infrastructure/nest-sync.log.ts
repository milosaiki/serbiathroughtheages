import { Logger } from '@nestjs/common';
import { SyncLog } from '../application/ports/repositories.port.js';

/** ADAPTER: SyncLog over Nest's Logger. */
export class NestSyncLog extends SyncLog {
  private readonly logger = new Logger('WikiSync');

  info(message: string): void {
    this.logger.log(message);
  }

  warn(message: string): void {
    this.logger.warn(message);
  }

  error(message: string): void {
    this.logger.error(message);
  }
}
