import { count, desc, eq, inArray } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db, type DbOrTx } from '../../db/client';
import { applications, candidateProfiles, jobs, users, type CandidateProfileRow } from '../../db/schema';
import { candidateApplication, isUuid, toUser, withId } from '../../db/mappers';
import { findUserById, isUniqueViolation } from '../users/user.queries';
import { deleteStoredFile, storeFile } from '../../lib/storage';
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

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/**
 * The display `location` ("Austin, TX" or "Lyon, France") built from the structured fields, so
 * talent search, AI matching and the employer views keep working with one string.
 * Returns undefined (unchanged) when the city is not part of the update.
 */
export function deriveLocation(input: { city?: string | null; state?: string | null; country?: string | null }) {
  if (input.city === undefined) return undefined;
  if (!input.city) return null;
  const country = input.country ?? 'US';
  if (country === 'US') return input.state ? `${input.city}, ${input.state}` : input.city;
  let countryName: string = country;
  try { countryName = regionNames.of(country) ?? country; } catch { /* unknown code: keep it */ }
  return [input.city, input.state, countryName].filter(Boolean).join(', ');
}

async function findProfileByUserId(userId: string) {
  if (!isUuid(userId)) return null;
  const [row] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1);
  return row ?? null;
}

/**
 * Profile photo (Profile > About you), stored privately like resumes and kept on the user
 * account (users.avatar_url). Replacing or removing it deletes the previous file.
 */
export const profilePhotoService = {
  async upload(userId: string, file: Express.Multer.File | undefined) {
    if (!file?.buffer?.length) throw new AppError('Photo file is required', 400);
    const user = await findUserById(userId);
    if (!user) throw new AppError('User not found', 404);
    const stored = await storeFile(file, 'profile-photos');
    await db.update(users).set({ avatarUrl: stored.secure_url, updatedAt: new Date() }).where(eq(users.id, user.id));
    await deleteStoredFile(user.avatarUrl);
    return { avatarUrl: stored.secure_url };
  },

  async remove(userId: string) {
    const user = await findUserById(userId);
    if (!user) throw new AppError('User not found', 404);
    await db.update(users).set({ avatarUrl: null, updatedAt: new Date() }).where(eq(users.id, user.id));
    await deleteStoredFile(user.avatarUrl);
    return { avatarUrl: null };
  },
};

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
    const { firstName, lastName, ...fields } = input;
    const location = deriveLocation(fields);
    const values: CandidateProfileValues = { ...fields, ...(location !== undefined ? { location } : {}) };
    // The single-value fields that talent search, AI matching and the recruiter views read
    // follow the lists: first desired title, and the current (else first) job of the history
    if (fields.desiredJobTitles) values.jobTitleOrDesiredRole = fields.desiredJobTitles[0] ?? null;
    if (fields.experiences) {
      const latest = fields.experiences.find((e) => e.current) ?? fields.experiences[0];
      values.recentJobTitle = latest?.title ?? null;
      values.recentEmployer = latest?.employer ?? null;
    }

    return db.transaction(async (tx) => {
      let user: { firstName: string; lastName: string } | undefined;
      if (firstName !== undefined || lastName !== undefined) {
        [user] = await tx
          .update(users)
          .set({ ...(firstName !== undefined ? { firstName } : {}), ...(lastName !== undefined ? { lastName } : {}), updatedAt: new Date() })
          .where(eq(users.id, userId))
          .returning({ firstName: users.firstName, lastName: users.lastName });
        if (!user) throw new AppError('User not found', 404);
      }
      // Create the profile if the candidate skipped onboarding, so "My profile" always works (#50)
      const profile = await upsertCandidateProfile(userId, values, tx);
      return user ? { profile, user } : { profile };
    });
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
      // The candidate chose to hide their phone number from recruiters
      candidateProfile: withId(profile.phoneVisible === false ? { ...profile, phoneNumber: null } : profile),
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

