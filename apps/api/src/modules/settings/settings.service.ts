import bcrypt from 'bcryptjs';
import { AppError } from '../../utils/app-error';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import { findUserById } from '../users/user.queries';
import { revokeAllRefreshTokens } from '../auth/auth.store';
import { ChangePasswordInput } from './settings.schemas';
import { env } from '../../config/env';

export const settingsService = {
  async changePassword(userId: string, input: ChangePasswordInput) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const passwordMatches = await bcrypt.compare(input.currentPassword, user.passwordHash);

    if (!passwordMatches) {
      throw new AppError('Current password is incorrect', 400);
    }

    if (input.currentPassword === input.newPassword) {
      throw new AppError('New password must be different from current password', 400);
    }

    const newPasswordHash = await bcrypt.hash(input.newPassword, Number(env.BCRYPT_ROUNDS));
    // New password and sign-out everywhere succeed together
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: newPasswordHash }).where(eq(users.id, user.id));
      await revokeAllRefreshTokens(user.id, tx);
    });

    return {
      message: 'Password changed successfully. Please log in again.',
    };
  },
};