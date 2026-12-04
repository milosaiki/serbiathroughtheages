import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';
import { DatabaseProbe } from '../domain/database.probe.js';

const TIMEOUT_MS = 2000;

@Injectable()
export class PrismaDatabaseProbe extends DatabaseProbe {
  constructor(private readonly db: PrismaService) {
    super();
  }

  async ping(): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Database ping timed out')),
        TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.db.$queryRaw`SELECT 1`, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
