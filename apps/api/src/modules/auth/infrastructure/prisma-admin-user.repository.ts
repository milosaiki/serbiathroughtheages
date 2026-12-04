import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service.js';
import type { AdminUser } from '../domain/admin-user.js';
import { AdminUserRepository } from '../domain/auth.ports.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = { id: true, email: true, passwordHash: true } as const;

@Injectable()
export class PrismaAdminUserRepository extends AdminUserRepository {
  constructor(private readonly db: PrismaService) {
    super();
  }

  findByEmail(email: string): Promise<AdminUser | null> {
    return this.db.adminUser.findUnique({ where: { email }, select: COLUMNS });
  }

  async findById(id: string): Promise<AdminUser | null> {
    // The column is uuid; a malformed id would make Postgres raise instead of returning nothing.
    if (!UUID.test(id)) {
      return null;
    }
    return this.db.adminUser.findUnique({ where: { id }, select: COLUMNS });
  }
}
