// Employer invitations: admins invite TriMerge recruiters; the invitee sets name and password from a
// single-use link (7 days). Accepting creates an active, verified EMPLOYER account (the link proves the
// email address) with no company details: TriMerge is the only company on the platform.
// Author: Ryan Naidji
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { env } from '../../config/env';
import { generateTokens } from '../../utils/generate-tokens';
import { sendEmployerInvitationEmail } from '../../lib/mailgun';
import { db } from '../../db/client';
import { employerInvitations, users, type EmployerInvitationRow } from '../../db/schema';
import { isUuid, toUser } from '../../db/mappers';
import { findUserByEmail, isUniqueViolation, normalizeEmail } from '../users/user.queries';
import { storeRefreshToken } from '../auth/auth.store';
import { getRefreshTokenExpiryDate } from '../onboarding/onboarding.service';
import { AcceptInvitationInput, CreateInvitationInput } from './invitation.schemas';

const INVITATION_DAYS = 7;
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function statusOf(inv: EmployerInvitationRow) {
  if (inv.acceptedAt) return 'ACCEPTED';
  if (inv.revokedAt) return 'REVOKED';
  if (inv.expiresAt < new Date()) return 'EXPIRED';
  return 'PENDING';
}

const formatInvitation = (inv: EmployerInvitationRow) => ({
  id: inv.id,
  email: inv.email,
  firstName: inv.firstName ?? '',
  lastName: inv.lastName ?? '',
  status: statusOf(inv),
  expiresAt: inv.expiresAt,
  acceptedAt: inv.acceptedAt ?? null,
  createdAt: inv.createdAt,
});

/** A pending invitation for this token, or an error the page can explain. */
async function findUsable(token: string) {
  const [inv] = await db
    .select()
    .from(employerInvitations)
    .where(eq(employerInvitations.tokenHash, hashToken(token)))
    .limit(1);
  if (!inv || inv.revokedAt) throw new AppError('This invitation link is not valid. Ask TriMerge for a new one.', 404);
  if (inv.acceptedAt) throw new AppError('This invitation was already used. Sign in instead.', 410);
  if (inv.expiresAt < new Date()) throw new AppError('This invitation has expired. Ask TriMerge for a new one.', 410);
  return inv;
}

export const invitationService = {
  async create(adminId: string, input: CreateInvitationInput) {
    // The admin id comes from the access token; a token from before the move to PostgreSQL is not valid
    if (!isUuid(adminId)) throw new AppError('Unauthorized', 401);
    const email = normalizeEmail(input.email);
    if (await findUserByEmail(email)) {
      throw new AppError('An account with this email already exists.', 409);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const inv = await db.transaction(async (tx) => {
      // A new invitation replaces any pending one for the same address
      await tx
        .update(employerInvitations)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(employerInvitations.email, email),
            isNull(employerInvitations.acceptedAt),
            isNull(employerInvitations.revokedAt)
          )
        );
      const [row] = await tx
        .insert(employerInvitations)
        .values({
          email,
          firstName: input.firstName,
          lastName: input.lastName,
          tokenHash: hashToken(token),
          invitedBy: adminId,
          expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000),
        })
        .returning();
      return row!;
    });
    const inviteUrl = `${env.WEB_APP_URL.replace(/\/$/, '')}/accept-invite?token=${encodeURIComponent(token)}`;
    try {
      await sendEmployerInvitationEmail({ to: inv.email, firstName: inv.firstName ?? undefined, inviteUrl, days: INVITATION_DAYS });
    } catch (error) {
      // The admin also gets the link in the response and can send it another way
      console.error('Failed to send employer invitation email:', error);
    }
    return { invitation: formatInvitation(inv), inviteUrl };
  },

  async list() {
    const items = await db
      .select()
      .from(employerInvitations)
      .orderBy(desc(employerInvitations.createdAt))
      .limit(100);
    return { invitations: items.map(formatInvitation) };
  },

  async revoke(id: string) {
    if (!isUuid(id)) throw new AppError('Invitation not found', 404);
    const [inv] = await db.select().from(employerInvitations).where(eq(employerInvitations.id, id)).limit(1);
    if (!inv) throw new AppError('Invitation not found', 404);
    if (inv.acceptedAt) throw new AppError('This invitation was already accepted.', 409);
    if (inv.revokedAt) return { invitation: formatInvitation(inv) };
    const [revoked] = await db
      .update(employerInvitations)
      .set({ revokedAt: new Date() })
      .where(eq(employerInvitations.id, inv.id))
      .returning();
    return { invitation: formatInvitation(revoked!) };
  },

  async lookup(token: string) {
    const inv = await findUsable(token);
    return { invitation: { email: inv.email, firstName: inv.firstName ?? '', lastName: inv.lastName ?? '', expiresAt: inv.expiresAt } };
  },

  async accept(input: AcceptInvitationInput) {
    const inv = await findUsable(input.token);
    if (await findUserByEmail(inv.email)) {
      throw new AppError('An account with this email already exists. Sign in instead.', 409);
    }

    const [firstName, ...rest] = input.fullName.trim().split(/\s+/);
    const passwordHash = await bcrypt.hash(input.password, Number(env.BCRYPT_ROUNDS));

    // Account creation and "invitation used" succeed together; the token can only be used once
    const user = await db
      .transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({
            email: normalizeEmail(inv.email),
            passwordHash,
            accountType: 'EMPLOYER',
            isVerified: true,
            status: 'ACTIVE',
            firstName: firstName ?? '',
            lastName: rest.join(' '),
            agreedToTermsAt: new Date(),
            lastLoginAt: new Date(),
            onboardingStep: 1,
            onboardingCompleted: true,
          })
          .returning();
        const used = await tx
          .update(employerInvitations)
          .set({ acceptedAt: new Date(), acceptedUserId: created!.id })
          .where(and(eq(employerInvitations.id, inv.id), isNull(employerInvitations.acceptedAt)))
          .returning({ id: employerInvitations.id });
        if (used.length === 0) throw new AppError('This invitation was already used. Sign in instead.', 410);
        return created!;
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw new AppError('An account with this email already exists. Sign in instead.', 409);
        }
        throw error;
      });

    // Signed in right away, like after email verification
    const tokens = generateTokens({ userId: user.id, email: user.email, accountType: user.accountType });
    await storeRefreshToken(user.id, tokens.refreshToken, getRefreshTokenExpiryDate());

    return {
      message: 'Your TriMerge recruiter account is ready.',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        onboardingStep: user.onboardingStep ?? 1,
        onboardingCompleted: true,
        profile: toUser(user).profile,
      },
    };
  },
};
