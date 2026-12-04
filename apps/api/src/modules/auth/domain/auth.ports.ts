import type { AdminIdentity, AdminUser } from './admin-user.js';

/** PORT: admin user persistence. Emails passed in are already normalized. */
export abstract class AdminUserRepository {
  abstract findByEmail(email: string): Promise<AdminUser | null>;
  abstract findById(id: string): Promise<AdminUser | null>;
}

/** PORT: one-way password hashing with constant-time verification. */
export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  /** False (never a throw) for a wrong password or an unparseable stored hash. */
  abstract verify(password: string, storedHash: string): Promise<boolean>;
}

export type IssuedToken = { token: string; expiresAt: Date };

/** PORT: issues and verifies bearer access tokens. */
export abstract class AccessTokenService {
  abstract issue(identity: AdminIdentity): Promise<IssuedToken>;
  /** The identity in a valid, unexpired token, or null. */
  abstract verify(token: string): Promise<AdminIdentity | null>;
}
