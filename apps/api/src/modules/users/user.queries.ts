// Small user lookups shared by the account modules (auth, onboarding, settings, admin, invitations...).
// Author: Ryan Naidji
import { eq, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client';
import { users, type UserRow } from '../../db/schema';
import { isUuid } from '../../db/mappers';

// Emails are stored trimmed and in lower case (the Mongoose model did the same)
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function findUserByEmail(email: string, tx: DbOrTx = db): Promise<UserRow | null> {
  const [row] = await tx
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizeEmail(email)}`)
    .limit(1);
  return row ?? null;
}

// Malformed ids (for example a token issued before the move to PostgreSQL) mean "no such user"
export async function findUserById(id: string, tx: DbOrTx = db): Promise<UserRow | null> {
  if (!isUuid(id)) return null;
  const [row] = await tx.select().from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}

// PostgreSQL unique violation (Drizzle may wrap the driver error)
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}
