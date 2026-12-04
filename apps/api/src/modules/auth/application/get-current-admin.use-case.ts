import { Injectable } from '@nestjs/common';
import { UnauthenticatedError } from '../../../shared/errors/domain-errors.js';
import { type AdminIdentity, identityOf } from '../domain/admin-user.js';
import { AdminUserRepository } from '../domain/auth.ports.js';

/** Resolves the token's subject against the database, so a deleted admin's token stops working for /me. */
@Injectable()
export class GetCurrentAdminUseCase {
  constructor(private readonly users: AdminUserRepository) {}

  async execute(adminId: string): Promise<AdminIdentity> {
    const user = await this.users.findById(adminId);
    if (!user) {
      throw new UnauthenticatedError('Admin no longer exists');
    }
    return identityOf(user);
  }
}
