import bcrypt from 'bcryptjs';
import { AppError } from '../../utils/app-error';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import { findUserById } from '../users/user.queries';
import { revokeAllRefreshTokens } from '../auth/auth.store';
import { ChangePasswordInput, UpdateNameInput } from './settings.schemas';
import { env } from '../../config/env';

export const settingsService = {
  /** First and last name of the signed-in account (users.first_name / last_name). */
  async updateName(userId: string, input: UpdateNameInput) {
    const [user] = await db
      .update(users)
      .set({ firstName: input.firstName, lastName: input.lastName, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({ firstName: users.firstName, lastName: users.lastName });
    if (!user) throw new AppError('User not found', 404);
    return { message: 'Your name has been saved.', user };
  },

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