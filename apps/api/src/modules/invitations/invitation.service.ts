// Employer invitations: admins invite TriMerge recruiters; the invitee sets name and password from a
// single-use link (7 days). Accepting creates an active, verified EMPLOYER account (the link proves the
// email address) with no company details: TriMerge is the only company on the platform.
// Author: Ryan Naidji
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Types } from 'mongoose';
import { AppError } from '../../utils/app-error';
import { env } from '../../config/env';
import { generateTokens } from '../../utils/generate-tokens';
import { sendEmployerInvitationEmail } from '../../lib/mailgun';
import { UserModel } from '../users/user.model';
import { RefreshTokenModel } from '../auth/refresh-token.model';
import { getRefreshTokenExpiryDate } from '../onboarding/onboarding.service';
import { EmployerInvitationModel, EmployerInvitationDocument } from './invitation.model';
import { AcceptInvitationInput, CreateInvitationInput } from './invitation.schemas';

const INVITATION_DAYS = 7;
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function statusOf(inv: EmployerInvitationDocument) {
  if (inv.acceptedAt) return 'ACCEPTED';
  if (inv.revokedAt) return 'REVOKED';
  if (inv.expiresAt < new Date()) return 'EXPIRED';
  return 'PENDING';
}

const formatInvitation = (inv: EmployerInvitationDocument) => ({
  id: String(inv._id),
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
  const inv = await EmployerInvitationModel.findOne({ tokenHash: hashToken(token) });
  if (!inv || inv.revokedAt) throw new AppError('This invitation link is not valid. Ask TriMerge for a new one.', 404);
  if (inv.acceptedAt) throw new AppError('This invitation was already used. Sign in instead.', 410);
  if (inv.expiresAt < new Date()) throw new AppError('This invitation has expired. Ask TriMerge for a new one.', 410);
  return inv;
}

export const invitationService = {
  async create(adminId: string, input: CreateInvitationInput) {
    if (await UserModel.exists({ email: input.email })) {
      throw new AppError('An account with this email already exists.', 409);
    }
    // A new invitation replaces any pending one for the same address
    await EmployerInvitationModel.updateMany(
      { email: input.email, acceptedAt: { $exists: false }, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
    const token = crypto.randomBytes(32).toString('base64url');
    const inv = await EmployerInvitationModel.create({
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      tokenHash: hashToken(token),
      invitedBy: new Types.ObjectId(adminId),
      expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000),
    });
    const inviteUrl = `${env.WEB_APP_URL.replace(/\/$/, '')}/accept-invite?token=${encodeURIComponent(token)}`;
    try {
      await sendEmployerInvitationEmail({ to: inv.email, firstName: inv.firstName, inviteUrl, days: INVITATION_DAYS });
    } catch (error) {
      // The admin also gets the link in the response and can send it another way
      console.error('Failed to send employer invitation email:', error);
    }
    return { invitation: formatInvitation(inv), inviteUrl };
  },

  async list() {
    const items = await EmployerInvitationModel.find().sort({ createdAt: -1 }).limit(100);
    return { invitations: items.map(formatInvitation) };
  },

  async revoke(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new AppError('Invitation not found', 404);
    const inv = await EmployerInvitationModel.findById(id);
    if (!inv) throw new AppError('Invitation not found', 404);
    if (inv.acceptedAt) throw new AppError('This invitation was already accepted.', 409);
    inv.revokedAt = inv.revokedAt ?? new Date();
    await inv.save();
    return { invitation: formatInvitation(inv) };
  },

  async lookup(token: string) {
    const inv = await findUsable(token);
    return { invitation: { email: inv.email, firstName: inv.firstName ?? '', lastName: inv.lastName ?? '', expiresAt: inv.expiresAt } };
  },

  async accept(input: AcceptInvitationInput) {
    const inv = await findUsable(input.token);
    if (await UserModel.exists({ email: inv.email })) {
      throw new AppError('An account with this email already exists. Sign in instead.', 409);
    }

    const [firstName, ...rest] = input.fullName.trim().split(/\s+/);
    const user = await UserModel.create({
      email: inv.email,
      passwordHash: await bcrypt.hash(input.password, Number(env.BCRYPT_ROUNDS)),
      accountType: 'EMPLOYER',
      isVerified: true,
      status: 'ACTIVE',
      profile: { firstName, lastName: rest.join(' ') },
      agreedToTermsAt: new Date(),
      onboardingStep: 1,
      onboardingCompleted: true,
    });

    inv.acceptedAt = new Date();
    inv.acceptedUserId = user._id;
    await inv.save();

    // Signed in right away, like after email verification
    const tokens = generateTokens({ userId: user._id.toString(), email: user.email, accountType: user.accountType });
    await RefreshTokenModel.create({
      userId: user._id,
      tokenHash: crypto.createHash('sha256').update(tokens.refreshToken).digest('hex'),
      expiresAt: getRefreshTokenExpiryDate(),
    });
    user.lastLoginAt = new Date();
    await user.save();

    return {
      message: 'Your TriMerge recruiter account is ready.',
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user._id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        onboardingStep: user.onboardingStep ?? 1,
        onboardingCompleted: true,
        profile: user.profile,
      },
    };
  },
};
