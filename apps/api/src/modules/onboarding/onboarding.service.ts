import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { env } from '../../config/env';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import { toUser } from '../../db/mappers';
import { findUserByEmail, findUserById, isUniqueViolation, normalizeEmail } from '../users/user.queries';
import {
  createOtpRecord,
  findLatestOtp,
  invalidateUnusedOtps,
  markOtpUsed,
  recordFailedOtpAttempt,
  sha256,
  storeRefreshToken,
} from '../auth/auth.store';
import { candidateProfiles } from '../../db/schema';
import { deriveLocation, upsertCandidateProfile } from '../candidates/candidate.service';
import { CANDIDATE_ONBOARDING_LAST_STEP } from '../candidates/candidate.constants';
import { generateOtp } from '../../utils/generate-otp';
import { generateTokens } from '../../utils/generate-tokens';
import { sendVerificationOtpEmail } from '../../lib/mailgun';
import {
  CandidateOnboardingProgressInput,
  CandidateStep2Input,
  CandidateStep3Input,
  OnboardingRegisterInput,
  OnboardingVerifyEmailInput,
} from './onboarding.schemas';

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ') || parts[0] || '';
  return { firstName, lastName };
}

function mapUiRoleToAccountType(role: 'Candidate' | 'Recruiter'): 'TALENT' | 'EMPLOYER' {
  return role === 'Candidate' ? 'TALENT' : 'EMPLOYER';
}

function hashOtp(otp: string): string {
  return sha256(otp);
}

function getOtpExpiryDate(): Date {
  return new Date(Date.now() + Number(env.OTP_EXPIRES_MINUTES) * 60000);
}

export function getRefreshTokenExpiryDate(): Date {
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

function normalizePrimaryHiringNeeds(primaryHiringNeeds?: string | string[]): string[] {
  if (!primaryHiringNeeds) {
    return [];
  }

  if (Array.isArray(primaryHiringNeeds)) {
    return primaryHiringNeeds.map((item) => item.trim()).filter(Boolean);
  }

  return primaryHiringNeeds
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

async function invalidateUnusedVerificationOtps(userId: string): Promise<void> {
  await invalidateUnusedOtps(userId, 'VERIFY_EMAIL');
}

/** Same "user + checks" step the candidate onboarding endpoints share. */
async function getVerifiedTalent(userId: string) {
  const user = await findUserById(userId);
  if (!user) throw new AppError('User not found', 404);
  if (user.accountType !== 'TALENT') throw new AppError('Forbidden', 403);
  if (!user.isVerified) throw new AppError('Email must be verified before continuing onboarding', 403);
  return user;
}

export const onboardingService = {
  async register(input: OnboardingRegisterInput) {
    // Employer accounts are TriMerge recruiters created by invitation (modules/invitations)
    if (input.role !== 'Candidate') {
      throw new AppError('Employer accounts are created by invitation from TriMerge.', 403);
    }
    const existing = await findUserByEmail(input.email);
    if (existing) {
      throw new AppError('User already exists', 409);
    }

    const { firstName, lastName } = splitFullName(input.fullName);
    const accountType = mapUiRoleToAccountType(input.role);
    const passwordHash = await bcrypt.hash(input.password, Number(env.BCRYPT_ROUNDS));

    let user;
    try {
      [user] = await db
        .insert(users)
        .values({
          email: normalizeEmail(input.email),
          passwordHash,
          accountType,
          isVerified: false,
          status: 'PENDING_VERIFICATION',
          firstName,
          lastName,
          agreedToTermsAt: new Date(),
          receiveUpdates: input.receiveUpdates ?? false,
          onboardingStep: 1,
          onboardingCompleted: false,
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError('User already exists', 409);
      throw error;
    }

    await invalidateUnusedVerificationOtps(user!.id);

    const otp = generateOtp();

    await createOtpRecord(user!.id, 'VERIFY_EMAIL', hashOtp(otp), getOtpExpiryDate());

    await sendVerificationOtpEmail(input.email, otp);

    return {
      message: 'Registration successful. Please verify your email to continue onboarding.',
      accountType,
      onboardingStep: 1,
    };
  },

  async verifyEmail(input: OnboardingVerifyEmailInput) {
    const user = await findUserByEmail(input.email);
    if (!user) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const otpDoc = await findLatestOtp(user.id, 'VERIFY_EMAIL');

    if (!otpDoc || otpDoc.usedAt || otpDoc.expiresAt < new Date()) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    const incomingHash = hashOtp(input.otp);

    if (incomingHash !== otpDoc.codeHash) {
      await recordFailedOtpAttempt(otpDoc.id);
      throw new AppError('Invalid or expired OTP', 400);
    }

    await markOtpUsed(otpDoc.id);

    const tokens = generateTokens({
      userId: user.id,
      email: user.email,
      accountType: user.accountType,
    });

    await storeRefreshToken(user.id, tokens.refreshToken, getRefreshTokenExpiryDate());

    const [verified] = await db
      .update(users)
      .set({
        isVerified: true,
        status: 'ACTIVE',
        onboardingStep: Math.max(user.onboardingStep ?? 1, 1),
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();
    const updated = verified!;

    return {
      message: 'Email verified successfully. You can continue onboarding.',
      onboardingStep: updated.onboardingStep,
      accountType: updated.accountType,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: updated.id,
        email: updated.email,
        accountType: updated.accountType,
        isVerified: updated.isVerified,
        status: updated.status,
        onboardingStep: updated.onboardingStep ?? 1,
        onboardingCompleted: updated.onboardingCompleted ?? false,
        receiveUpdates: updated.receiveUpdates ?? false,
        agreedToTermsAt: updated.agreedToTermsAt,
        profile: toUser(updated).profile,
      },
    };
  },

  async resendVerification(email: string) {
    const user = await findUserByEmail(email);
    if (!user) {
      return { message: 'If the account exists, a new verification code has been sent.' };
    }

    await invalidateUnusedVerificationOtps(user.id);

    const otp = generateOtp();

    await createOtpRecord(user.id, 'VERIFY_EMAIL', hashOtp(otp), getOtpExpiryDate());

    await sendVerificationOtpEmail(email, otp);

    return { message: 'If the account exists, a new verification code has been sent.' };
  },

  async getStatus(userId: string) {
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
        onboardingStep: user.onboardingStep ?? 1,
        onboardingCompleted: user.onboardingCompleted ?? false,
        receiveUpdates: user.receiveUpdates ?? false,
        agreedToTermsAt: user.agreedToTermsAt,
        profile: toUser(user).profile,
      },
    };
  },

  async saveCandidateStep2(userId: string, input: CandidateStep2Input) {
    const user = await getVerifiedTalent(userId);

    const profile = await upsertCandidateProfile(user.id, {
      phoneNumber: input.phoneNumber,
      location: input.location,
      jobTitleOrDesiredRole: input.jobTitleOrDesiredRole,
      yearsOfExperience: input.yearsOfExperience,
      linkedinUrl: input.linkedinUrl,
      ...(input.resumeUrl ? { resumeUrl: input.resumeUrl } : {}),
    });

    const onboardingStep = Math.max(user.onboardingStep ?? 1, 2);
    await db.update(users).set({ onboardingStep }).where(eq(users.id, user.id));

    return {
      message: 'Candidate onboarding step 2 saved successfully.',
      onboardingStep,
      profile,
    };
  },

  async saveCandidateStep3(userId: string, input: CandidateStep3Input) {
    const user = await getVerifiedTalent(userId);

    const profile = await upsertCandidateProfile(user.id, {
      skills: input.skills,
      professionalSummary: input.professionalSummary,
      bio: input.professionalSummary,
    });

    await db.update(users).set({ onboardingStep: 3, onboardingCompleted: true }).where(eq(users.id, user.id));

    return {
      message: 'Candidate onboarding completed successfully.',
      onboardingStep: 3,
      onboardingCompleted: true,
      profile,
    };
  },

  /**
   * Saves one step of the Indeed-style candidate onboarding (any subset of the profile fields) and
   * moves the resume point to the next step. Going back to an earlier step never moves it backwards.
   */
  async saveCandidateProgress(userId: string, input: CandidateOnboardingProgressInput) {
    const user = await getVerifiedTalent(userId);
    const { step, ...fields } = input;

    const location = deriveLocation(fields);
    const profile = await upsertCandidateProfile(user.id, {
      ...fields,
      ...(location !== undefined ? { location } : {}),
      // The summary is also shown as the bio elsewhere (same as the former step 3)
      ...(fields.professionalSummary !== undefined ? { bio: fields.professionalSummary } : {}),
    });

    const onboardingStep = Math.min(Math.max(user.onboardingStep ?? 1, step + 1), CANDIDATE_ONBOARDING_LAST_STEP);
    if (!user.onboardingCompleted) {
      await db.update(users).set({ onboardingStep }).where(eq(users.id, user.id));
    }

    return {
      message: 'Onboarding progress saved.',
      onboardingStep: user.onboardingCompleted ? user.onboardingStep : onboardingStep,
      onboardingCompleted: user.onboardingCompleted ?? false,
      profile,
    };
  },

  /** Finishes the candidate onboarding once the fields recruiters rely on are filled in. */
  async completeCandidateOnboarding(userId: string) {
    const user = await getVerifiedTalent(userId);
    const [profile] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, user.id)).limit(1);

    const missing: string[] = [];
    if (!profile?.city) missing.push('city');
    if (!profile?.jobTitleOrDesiredRole) missing.push('desired job title');
    if (missing.length) {
      throw new AppError(`Please add your ${missing.join(' and ')} before finishing.`, 400);
    }

    await db
      .update(users)
      .set({ onboardingStep: CANDIDATE_ONBOARDING_LAST_STEP, onboardingCompleted: true })
      .where(eq(users.id, user.id));

    return {
      message: 'Candidate onboarding completed successfully.',
      onboardingStep: CANDIDATE_ONBOARDING_LAST_STEP,
      onboardingCompleted: true,
    };
  },
};
