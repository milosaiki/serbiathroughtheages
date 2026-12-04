import type { AdminIdentity } from '@srb/contracts';

export type { AdminIdentity };

export type AdminUser = {
  readonly id: string;
  readonly email: string;
  /** Self-describing hash string produced by a PasswordHasher. Never leaves the auth module. */
  readonly passwordHash: string;
};

/** Emails are stored and compared lower-cased and trimmed. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function identityOf(user: AdminUser): AdminIdentity {
  return { id: user.id, email: user.email };
}
