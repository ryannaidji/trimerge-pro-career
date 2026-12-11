import { count, desc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import { applications, employerProfiles, jobs, type EmployerProfileRow } from '../../db/schema';
import { isUuid, publicJob, toUser, withId } from '../../db/mappers';
import { findUserById, isUniqueViolation } from '../users/user.queries';
import { CreateEmployerProfileInput, UpdateEmployerProfileInput } from './employer.schemas';

function normalizePrimaryHiringNeeds(primaryHiringNeeds?: string | string[]): string[] | undefined {
  if (primaryHiringNeeds === undefined) {
    return undefined;
  }

  if (Array.isArray(primaryHiringNeeds)) {
    return primaryHiringNeeds.map((item) => item.trim()).filter(Boolean);
  }

  return primaryHiringNeeds
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

async function findProfileByUserId(userId: string) {
  if (!isUuid(userId)) return null;
  const [row] = await db.select().from(employerProfiles).where(eq(employerProfiles.userId, userId)).limit(1);
  return row ?? null;
}

const formatProfile = (profile: EmployerProfileRow) => ({
  ...withId(profile),
  primaryHiringNeeds: normalizePrimaryHiringNeeds(profile.primaryHiringNeeds),
});

export const employerService = {
  async create(userId: string, input: CreateEmployerProfileInput) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'EMPLOYER') {
      throw new AppError('Forbidden', 403);
    }

    const existingProfile = await findProfileByUserId(user.id);
    if (existingProfile) {
      throw new AppError('Employer profile already exists', 409);
    }

    try {
      const [profile] = await db
        .insert(employerProfiles)
        .values({
          ...input,
          userId: user.id,
          primaryHiringNeeds: normalizePrimaryHiringNeeds(input.primaryHiringNeeds),
        })
        .returning();
      return { profile: withId(profile!) };
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError('Employer profile already exists', 409);
      throw error;
    }
  },

  async getMe(userId: string) {
    const profile = await findProfileByUserId(userId);

    if (!profile) {
      throw new AppError('Employer profile not found', 404);
    }

    return { profile: formatProfile(profile) };
  },

  async updateMe(userId: string, input: UpdateEmployerProfileInput) {
    const normalizedInput = {
      ...input,
      ...(input.primaryHiringNeeds !== undefined
        ? { primaryHiringNeeds: normalizePrimaryHiringNeeds(input.primaryHiringNeeds) }
        : {}),
    };

    if (!isUuid(userId)) {
      throw new AppError('Employer profile not found', 404);
    }

    // An empty update still returns the profile (Mongo $set with no fields)
    const hasChanges = Object.values(normalizedInput).some((v) => v !== undefined);
    const [profile] = hasChanges
      ? await db.update(employerProfiles).set(normalizedInput).where(eq(employerProfiles.userId, userId)).returning()
      : await db.select().from(employerProfiles).where(eq(employerProfiles.userId, userId)).limit(1);

    if (!profile) {
      throw new AppError('Employer profile not found', 404);
    }

    return { profile: withId(profile) };
  },

  async getById(id: string) {
    if (!isUuid(id)) {
      throw new AppError('Employer profile not found', 404);
    }
    const [profile] = await db.select().from(employerProfiles).where(eq(employerProfiles.id, id)).limit(1);

    if (!profile) {
      throw new AppError('Employer profile not found', 404);
    }

    const user = await findUserById(profile.userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const [statusCounts, recentJobRows] = await Promise.all([
      db
        .select({ status: jobs.status, n: count() })
        .from(jobs)
        .where(eq(jobs.employerId, user.id))
        .groupBy(jobs.status),
      db.select().from(jobs).where(eq(jobs.employerId, user.id)).orderBy(desc(jobs.createdAt)).limit(5),
    ]);

    const countOf = (status: string) => statusCounts.find((c) => c.status === status)?.n ?? 0;
    const totalJobs = statusCounts.reduce((sum, c) => sum + c.n, 0);

    const totalApplications = totalJobs
      ? await db.$count(
          applications,
          inArray(applications.jobId, db.select({ id: jobs.id }).from(jobs).where(eq(jobs.employerId, user.id)))
        )
      : 0;

    return {
      employer: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
        isVerified: user.isVerified,
        status: user.status,
        profile: toUser(user).profile,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      employerProfile: formatProfile(profile),
      jobSummary: {
        totalJobs,
        openJobs: countOf('OPEN'),
        closedJobs: countOf('CLOSED'),
        draftJobs: countOf('DRAFT'),
        totalApplications,
      },
      // Job tags are private to the employer's own job pages
      recentJobs: recentJobRows.map((job) => withId(publicJob(job))),
    };
  },
};
