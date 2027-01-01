import { and, eq } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import { refreshTokens, users } from '../../db/schema';
import { isUuid, profileColumns, toUser } from '../../db/mappers';
import { findUserByEmail, findUserById, isUniqueViolation, normalizeEmail } from '../users/user.queries';
import {
  createOtpRecord,
  findLatestOtp,
  invalidateUnusedOtps,
  markOtpUsed,
  recordFailedOtpAttempt,
  revokeAllRefreshTokens,
  sha256,
  storeRefreshToken,
} from './auth.store';
import { RegisterInput } from './auth.schemas';
import bcrypt from 'bcryptjs';
import jwt, { Secret, SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { generateOtp } from '../../utils/generate-otp';
import { generateTokens } from '../../utils/generate-tokens';
import { sendResetPasswordEmail, sendVerificationOtpEmail } from '../../lib/mailgun';

// === Internal helpers ===

function hashOtp(otp: string): string {
  return sha256(otp);
}

function getOtpExpiryDate(): Date {
  return new Date(Date.now() + Number(env.OTP_EXPIRES_MINUTES) * 60000);
}

function getRefreshTokenExpiryDate(): Date {
  let expiresMs = 0;
  const match = /^([0-9]+)([smhd])$/.exec(env.JWT_REFRESH_EXPIRES_IN);
  if (match) {
    const value = parseInt(match[1], 10);
    const unit = match[2];
    if (unit === 's') expiresMs = value * 1000;
    else if (unit === 'm') expiresMs = value * 60 * 1000;
    else if (unit === 'h') expiresMs = value * 60 * 60 * 1000;
    else if (unit === 'd') expiresMs = value * 24 * 60 * 60 * 1000;
  } else {
    expiresMs = Number(env.JWT_REFRESH_EXPIRES_IN) * 1000;
  }
  return new Date(Date.now() + expiresMs);
}

// === Auth Service ===

export const authService = {
  async register(input: RegisterInput) {
    // Employer accounts are TriMerge recruiters created by invitation (modules/invitations)
    if (input.accountType !== 'TALENT') {
      throw new AppError('Employer accounts are created by invitation from TriMerge.', 403);
    }
    const existing = await findUserByEmail(input.email);
    if (existing) {
      throw new AppError('User already exists', 409);
    }

    const passwordHash = await bcrypt.hash(input.password, Number(env.BCRYPT_ROUNDS));

    let user;
    try {
      [user] = await db
        .insert(users)
        .values({
          email: normalizeEmail(input.email),
          passwordHash,
          accountType: input.accountType,
          isVerified: false,
          status: 'PENDING_VERIFICATION',
          firstName: input.firstName,
          lastName: input.lastName,
          ...profileColumns({ phone: input.phone, companyName: input.companyName, avatarUrl: input.avatarUrl }),
        })
        .returning();
    } catch (error) {
      // Two sign-ups with the same email at the same time
      if (isUniqueViolation(error)) throw new AppError('User already exists', 409);
      throw error;
    }

    await invalidateUnusedOtps(user!.id, 'VERIFY_EMAIL');

    const otp = generateOtp();

    const codeHash = hashOtp(otp);
    const expiresAt = getOtpExpiryDate();

    await createOtpRecord(user!.id, 'VERIFY_EMAIL', codeHash, expiresAt);

    await sendVerificationOtpEmail(input.email, otp);

    return { message: 'Registration successful. Please verify your email with the OTP sent.' };
  },

  async verifyOtp(input: { email: string; otp: string; type: 'VERIFY_EMAIL' | 'RESET_PASSWORD' }) {
    const user = await findUserByEmail(input.email);
    if (!user) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const otpDoc = await findLatestOtp(user.id, input.type);
    if (!otpDoc || otpDoc.usedAt || otpDoc.expiresAt < new Date()) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const incomingHash = hashOtp(input.otp);

    if (incomingHash !== otpDoc.codeHash) {
      await recordFailedOtpAttempt(otpDoc.id);
      throw new AppError('Invalid or expired OTP', 400);
    }

    await markOtpUsed(otpDoc.id);

    if (input.type === 'VERIFY_EMAIL') {
      const [verified] = await db
        .update(users)
        .set({ isVerified: true, status: 'ACTIVE', lastLoginAt: new Date() })
        .where(eq(users.id, user.id))
        .returning();

      const tokens = generateTokens({
        userId: verified!.id,
        email: verified!.email,
        accountType: verified!.accountType,
      });

      await storeRefreshToken(verified!.id, tokens.refreshToken, getRefreshTokenExpiryDate());

      return {
        message: 'Email verified successfully.',
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: {
          id: verified!.id,
          email: verified!.email,
          accountType: verified!.accountType,
          isVerified: verified!.isVerified,
          status: verified!.status,
          profile: toUser(verified!).profile,
        },
      };
    }

    return { message: 'OTP verified successfully.' };
  },

  async resendOtp(input: { email: string; type: 'VERIFY_EMAIL' | 'RESET_PASSWORD' }) {
    const user = await findUserByEmail(input.email);
    if (!user) {
      return { message: 'If the account exists, a new OTP has been sent.' };
    }

    await invalidateUnusedOtps(user.id, input.type);

    const otp = generateOtp();

    const codeHash = hashOtp(otp);
    const expiresAt = getOtpExpiryDate();

    await createOtpRecord(user.id, input.type, codeHash, expiresAt);

    if (input.type === 'VERIFY_EMAIL') {
      await sendVerificationOtpEmail(input.email, otp);
    } else {
      await sendResetPasswordEmail(input.email, otp);
    }

    return { message: 'If the account exists, a new OTP has been sent.' };
  },

  async login(input: { email: string; password: string }) {
    const user = await findUserByEmail(input.email);
    if (!user) {
      throw new AppError('Invalid credentials', 401);
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid credentials', 401);
    }

    if (!user.isVerified || user.status !== 'ACTIVE') {
      throw new AppError('Account is not active or verified', 403);
    }

    const tokens = generateTokens({
      userId: user.id,
      email: user.email,
      accountType: user.accountType,
    });

    await storeRefreshToken(user.id, tokens.refreshToken, getRefreshTokenExpiryDate());

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    return {
      message: 'Login successful.',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        onboardingStep: user.onboardingStep ?? 1,
        onboardingCompleted: user.onboardingCompleted ?? false,
        profile: toUser(user).profile,
      },
    };
  },

  async forgotPassword(input: { email: string }) {
    const user = await findUserByEmail(input.email);

    if (!user) {
      return { message: 'If the account exists, password reset instructions have been sent.' };
    }

    await invalidateUnusedOtps(user.id, 'RESET_PASSWORD');

    const otp = generateOtp();

    const codeHash = hashOtp(otp);
    const expiresAt = getOtpExpiryDate();

    await createOtpRecord(user.id, 'RESET_PASSWORD', codeHash, expiresAt);

    await sendResetPasswordEmail(input.email, otp);

    return { message: 'If the account exists, password reset instructions have been sent.' };
  },

  async resetPassword(input: { email: string; otp: string; newPassword: string }) {
    const user = await findUserByEmail(input.email);
    if (!user) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const otpDoc = await findLatestOtp(user.id, 'RESET_PASSWORD');
    if (!otpDoc || otpDoc.usedAt || otpDoc.expiresAt < new Date()) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const incomingHash = hashOtp(input.otp);
    if (incomingHash !== otpDoc.codeHash) {
      await recordFailedOtpAttempt(otpDoc.id);
      throw new AppError('Invalid or expired OTP', 400);
    }

    await markOtpUsed(otpDoc.id);

    const passwordHash = await bcrypt.hash(input.newPassword, Number(env.BCRYPT_ROUNDS));
    // New password and sign-out everywhere succeed together
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
      await revokeAllRefreshTokens(user.id, tx);
    });

    return { message: 'Password reset successfully.' };
  },

  async refreshToken(input: { refreshToken: string }) {
    let decoded: { userId: string; email: string; accountType: 'EMPLOYER' | 'TALENT' | 'ADMIN' };

    try {
      decoded = jwt.verify(input.refreshToken, env.JWT_REFRESH_SECRET as Secret) as {
        userId: string;
        email: string;
        accountType: 'EMPLOYER' | 'TALENT' | 'ADMIN';
      };
    } catch {
      throw new AppError('Invalid refresh token', 401);
    }

    // Tokens signed before the move to PostgreSQL carry a non-UUID user id: they cannot be valid
    if (!isUuid(decoded.userId)) {
      throw new AppError('Invalid refresh token', 401);
    }

    const tokenHash = sha256(input.refreshToken);

    const [storedToken] = await db
      .select()
      .from(refreshTokens)
      .where(and(eq(refreshTokens.userId, decoded.userId), eq(refreshTokens.tokenHash, tokenHash)))
      .limit(1);

    if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
      throw new AppError('Invalid refresh token', 401);
    }

    // Suspended or deleted accounts cannot get new access tokens
    const tokenOwner = await findUserById(decoded.userId);
    if (!tokenOwner || tokenOwner.status !== 'ACTIVE') {
      throw new AppError('Account is not active', 403);
    }

    const accessOptions: SignOptions = {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    };

    const accessToken = jwt.sign(
      {
        userId: decoded.userId,
        email: decoded.email,
        accountType: decoded.accountType,
      },
      env.JWT_ACCESS_SECRET as Secret,
      accessOptions
    );

    return {
      message: 'Token refreshed successfully.',
      accessToken,
      refreshToken: input.refreshToken,
    };
  },

  async me(userId: string) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        profile: toUser(user).profile,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };
  },
};
