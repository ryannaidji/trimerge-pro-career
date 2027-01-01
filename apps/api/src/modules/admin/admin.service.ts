import { and, desc, eq, ilike, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import {
  applications,
  bookmarks,
  candidateProfiles,
  employerProfiles,
  jobs,
  otpCodes,
  refreshTokens,
  users,
} from '../../db/schema';
import { isUuid, likePattern, publicJob, toUser, withId } from '../../db/mappers';
import { findUserById } from '../users/user.queries';
import {
  ListAdminJobsQuery,
  ListAdminUsersQuery,
  UpdateAdminJobStatusInput,
  UpdateAdminUserStatusInput,
} from './admin.schemas';

// Same 100-character cap the old escapeRegex applied to search terms
const searchTerm = (value: string) => likePattern(value.slice(0, 100));

export const adminService = {
  async listUsers(query: ListAdminUsersQuery) {
    const { page, limit, accountType, status, search } = query;
    const skip = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (accountType) conditions.push(eq(users.accountType, accountType));
    if (status) conditions.push(eq(users.status, status));
    if (search) {
      const pattern = searchTerm(search);
      conditions.push(
        or(
          ilike(users.email, pattern),
          ilike(users.firstName, pattern),
          ilike(users.lastName, pattern),
          ilike(users.companyName, pattern)
        )!
      );
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, total] = await Promise.all([
      db.select().from(users).where(where).orderBy(desc(users.createdAt)).offset(skip).limit(limit),
      db.$count(users, where),
    ]);

    // Only the fields the old select returned (never the password hash)
    const list = rows.map((row) => {
      const u = toUser(row);
      return {
        _id: u._id,
        id: u.id,
        email: u.email,
        accountType: u.accountType,
        isVerified: u.isVerified,
        status: u.status,
        profile: u.profile,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      };
    });

    return {
      users: list,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async updateUserStatus(userId: string, input: UpdateAdminUserStatusInput) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(users).set({ status: input.status }).where(eq(users.id, user.id)).returning();

      // Suspending a user signs them out everywhere: revoke all refresh tokens
      if (input.status === 'SUSPENDED') {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, user.id), isNull(refreshTokens.revokedAt)));
      }
      return row!;
    });

    return {
      message: 'User status updated successfully.',
      user: {
        id: updated.id,
        email: updated.email,
        accountType: updated.accountType,
        status: updated.status,
      },
    };
  },

  async deleteUser(userId: string) {
    const user = await findUserById(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType === 'ADMIN') {
      throw new AppError('Admin accounts cannot be deleted through this endpoint', 403);
    }

    // Explicit deletes (same data as before). The foreign keys would cascade most of them, but a
    // candidate's applications are only "set null" by the schema, so they must be removed here.
    await db.transaction(async (tx) => {
      if (user.accountType === 'TALENT') {
        await tx.delete(candidateProfiles).where(eq(candidateProfiles.userId, user.id));
        await tx.delete(bookmarks).where(eq(bookmarks.candidateId, user.id));
        await tx.delete(applications).where(eq(applications.candidateId, user.id));
      }

      if (user.accountType === 'EMPLOYER') {
        const jobIds = (await tx.select({ id: jobs.id }).from(jobs).where(eq(jobs.employerId, user.id))).map((j) => j.id);
        await tx.delete(employerProfiles).where(eq(employerProfiles.userId, user.id));
        if (jobIds.length > 0) {
          await tx.delete(applications).where(inArray(applications.jobId, jobIds));
        }
        await tx.delete(jobs).where(eq(jobs.employerId, user.id));
      }

      await tx.delete(otpCodes).where(eq(otpCodes.userId, user.id));
      await tx.delete(refreshTokens).where(eq(refreshTokens.userId, user.id));
      await tx.delete(users).where(eq(users.id, user.id));
    });

    return {
      message: 'User and related data deleted successfully.',
      deletedUser: {
        id: user.id,
        email: user.email,
        accountType: user.accountType,
      },
    };
  },

  async listJobs(query: ListAdminJobsQuery) {
    const { page, limit, status, search } = query;
    const skip = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (status) conditions.push(eq(jobs.status, status));
    if (search) {
      const pattern = searchTerm(search);
      conditions.push(or(ilike(jobs.title, pattern), ilike(jobs.description, pattern), ilike(jobs.location, pattern))!);
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, total] = await Promise.all([
      db.select().from(jobs).where(where).orderBy(desc(jobs.createdAt)).offset(skip).limit(limit),
      db.$count(jobs, where),
    ]);

    return {
      // Admins never see the employer's private tags
      jobs: rows.map((job) => withId(publicJob(job))),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async updateJobStatus(jobId: string, input: UpdateAdminJobStatusInput) {
    if (!isUuid(jobId)) {
      throw new AppError('Job not found', 404);
    }

    const [job] = await db.update(jobs).set({ status: input.status }).where(eq(jobs.id, jobId)).returning();

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    return {
      message: 'Job status updated successfully.',
      job: withId(publicJob(job)),
    };
  },
};
