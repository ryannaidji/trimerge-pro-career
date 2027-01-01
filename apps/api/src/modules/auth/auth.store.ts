// OTP codes and refresh tokens in PostgreSQL, shared by auth, onboarding, settings, admin and invitations.
// Author: Ryan Naidji
import crypto from 'crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, type DbOrTx } from '../../db/client';
import { otpCodes, refreshTokens, type OtpCodeRow } from '../../db/schema';
import type { OtpCodeType } from './auth.types';

export const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

/** Marks every unused code of this type as used, so only the newest one works. */
export async function invalidateUnusedOtps(userId: string, type: OtpCodeType, tx: DbOrTx = db): Promise<void> {
  await tx
    .update(otpCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(otpCodes.userId, userId), eq(otpCodes.type, type), isNull(otpCodes.usedAt)));
}

export async function createOtpRecord(
  userId: string,
  type: OtpCodeType,
  codeHash: string,
  expiresAt: Date,
  tx: DbOrTx = db
): Promise<void> {
  await tx.insert(otpCodes).values({ userId, type, codeHash, expiresAt, attemptCount: 0 });
}

/** The most recent code of this type for the user. */
export async function findLatestOtp(userId: string, type: OtpCodeType): Promise<OtpCodeRow | null> {
  const [row] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.userId, userId), eq(otpCodes.type, type)))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);
  return row ?? null;
}

export async function recordFailedOtpAttempt(otpId: string): Promise<void> {
  await db
    .update(otpCodes)
    .set({ attemptCount: sql`${otpCodes.attemptCount} + 1` })
    .where(eq(otpCodes.id, otpId));
}

export async function markOtpUsed(otpId: string): Promise<void> {
  await db.update(otpCodes).set({ usedAt: new Date() }).where(eq(otpCodes.id, otpId));
}

/** Stores the SHA-256 hash of a newly issued refresh token. */
export async function storeRefreshToken(userId: string, refreshToken: string, expiresAt: Date, tx: DbOrTx = db) {
  await tx.insert(refreshTokens).values({ userId, tokenHash: sha256(refreshToken), expiresAt });
}

/** Revokes every refresh token of the user that is still valid (signs them out everywhere). */
export async function revokeAllRefreshTokens(userId: string, tx: DbOrTx = db): Promise<void> {
  await tx
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}
