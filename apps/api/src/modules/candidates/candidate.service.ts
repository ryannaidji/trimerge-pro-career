import { count, desc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db, type DbOrTx } from '../../db/client';
import { applications, candidateProfiles, jobs, type CandidateProfileRow } from '../../db/schema';
import { candidateApplication, isUuid, toUser, withId } from '../../db/mappers';
import { findUserById, isUniqueViolation } from '../users/user.queries';
import { CreateCandidateProfileInput, UpdateCandidateProfileInput } from './candidate.schemas';

type CandidateProfileValues = Partial<Omit<CandidateProfileRow, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>;

/**
 * Creates the candidate's profile or updates the given fields (Mongo findOneAndUpdate with upsert).
 * Undefined values are left unchanged, like Mongoose did.
 */
export async function upsertCandidateProfile(userId: string, values: CandidateProfileValues, tx: DbOrTx = db) {
  const [row] = await tx
    .insert(candidateProfiles)
    .values({ ...values, userId })
    .onConflictDoUpdate({
      target: candidateProfiles.userId,
      // updatedAt keeps the set non-empty when no field is given
      set: { ...values, updatedAt: new Date() },
    })
    .returning();
  return withId(row!);
}

async function findProfileByUserId(userId: string) {
  if (!isUuid(userId)) return null;
  const [row] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1);
  return row ?? null;
}

export const candidateService = {
  async create(userId: string, input: CreateCandidateProfileInput) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'TALENT') {
      throw new AppError('Forbidden', 403);
    }

    const existingProfile = await findProfileByUserId(user.id);
    if (existingProfile) {
      throw new AppError('Candidate profile already exists', 409);
    }

    try {
      const [profile] = await db
        .insert(candidateProfiles)
        .values({ ...input, userId: user.id })
        .returning();
      return { profile: withId(profile!) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError('Candidate profile already exists', 409);
      }
      throw error;
    }
  },

  async getMe(userId: string) {
    const profile = await findProfileByUserId(userId);

    if (!profile) {
      throw new AppError('Candidate profile not found', 404);
    }

    return { profile: withId(profile) };
  },

  async updateMe(userId: string, input: UpdateCandidateProfileInput) {
    if (!isUuid(userId)) {
      throw new AppError('User not found', 404);
    }
    // Create the profile if the candidate skipped onboarding, so "My profile" always works (#50)
    const profile = await upsertCandidateProfile(userId, input);

    return { profile };
  },

  async getById(id: string) {
    if (!isUuid(id)) {
      throw new AppError('Candidate profile not found', 404);
    }
    const [profile] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.id, id)).limit(1);

    if (!profile) {
      throw new AppError('Candidate profile not found', 404);
    }

    const user = await findUserById(profile.userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const [statusCounts, recentRows] = await Promise.all([
      db
        .select({ status: applications.status, n: count() })
        .from(applications)
        .where(eq(applications.candidateId, user.id))
        .groupBy(applications.status),
      db
        .select()
        .from(applications)
        .where(eq(applications.candidateId, user.id))
        .orderBy(desc(applications.createdAt))
        .limit(5),
    ]);

    const countOf = (status: string) => statusCounts.find((c) => c.status === status)?.n ?? 0;
    const totalApplications = statusCounts.reduce((sum, c) => sum + c.n, 0);

    // populate('jobId', 'title location employmentType status')
    const jobIds = [...new Set(recentRows.map((a) => a.jobId))];
    const jobRows = jobIds.length
      ? await db
          .select({
            id: jobs.id,
            title: jobs.title,
            location: jobs.location,
            employmentType: jobs.employmentType,
            status: jobs.status,
          })
          .from(jobs)
          .where(inArray(jobs.id, jobIds))
      : [];
    const jobsById = new Map(jobRows.map((j) => [j.id, withId(j)]));

    const recentApplications = recentRows.map((a) => ({
      ...withId(candidateApplication(a)),
      jobId: jobsById.get(a.jobId) ?? null,
    }));

    return {
      candidate: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        profile: toUser(user).profile,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      candidateProfile: withId(profile),
      applicationSummary: {
        totalApplications,
        pendingApplications: countOf('PENDING'),
        reviewedApplications: countOf('REVIEWED'),
        shortlistedApplications: countOf('SHORTLISTED'),
        rejectedApplications: countOf('REJECTED'),
        hiredApplications: countOf('HIRED'),
      },
      recentApplications,
    };
  },
};

