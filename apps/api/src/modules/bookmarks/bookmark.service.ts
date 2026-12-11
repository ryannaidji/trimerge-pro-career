import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { bookmarks, jobs, users } from '../../db/schema';
import { publicJob, withId } from '../../db/mappers';
import { AppError } from '../../utils/app-error';
import { assertId, pageParams } from '../jobs/job.service';
import { CreateBookmarkInput } from './bookmark.schemas';

const isUniqueViolation = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } } | undefined;
  return e?.code === '23505' || e?.cause?.code === '23505';
};

export const bookmarkService = {
  async create(candidateId: string, input: CreateBookmarkInput) {
    assertId(candidateId);
    const [user] = await db.select({ accountType: users.accountType }).from(users).where(eq(users.id, candidateId)).limit(1);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'TALENT') {
      throw new AppError('Forbidden', 403);
    }

    assertId(input.jobId);
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, input.jobId)).limit(1);
    if (!job) {
      throw new AppError('Job not found', 404);
    }

    const [existing] = await db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(and(eq(bookmarks.candidateId, candidateId), eq(bookmarks.jobId, input.jobId)))
      .limit(1);

    if (existing) {
      throw new AppError('Job already bookmarked', 409);
    }

    try {
      const [bookmark] = await db.insert(bookmarks).values({ candidateId, jobId: input.jobId }).returning();
      return { bookmark: withId(bookmark!) };
    } catch (err) {
      // Two saves of the same job at once
      if (isUniqueViolation(err)) throw new AppError('Job already bookmarked', 409);
      throw err;
    }
  },

  async getMyBookmarks(candidateId: string, page = 1, limit = 10) {
    assertId(candidateId);
    const p = pageParams(page, limit, 10);
    const where = eq(bookmarks.candidateId, candidateId);

    const [rows, total] = await Promise.all([
      db
        .select({ bookmark: bookmarks, job: jobs })
        .from(bookmarks)
        .leftJoin(jobs, eq(jobs.id, bookmarks.jobId))
        .where(where)
        .orderBy(desc(bookmarks.createdAt), desc(bookmarks.id))
        .offset(p.offset)
        .limit(p.limit),
      db.$count(bookmarks, where),
    ]);

    return {
      // `jobId` holds the saved job itself (without its private tags), as before
      bookmarks: rows.map(({ bookmark, job }) => ({
        ...withId(bookmark),
        jobId: job ? withId(publicJob(job)) : null,
      })),
      pagination: {
        page: p.page,
        limit: p.limit,
        total,
        totalPages: Math.ceil(total / p.limit),
      },
    };
  },

  async remove(candidateId: string, jobId: string) {
    assertId(candidateId);
    assertId(jobId);
    const [bookmark] = await db
      .delete(bookmarks)
      .where(and(eq(bookmarks.candidateId, candidateId), eq(bookmarks.jobId, jobId)))
      .returning({ id: bookmarks.id });

    if (!bookmark) {
      throw new AppError('Bookmark not found', 404);
    }

    return { message: 'Bookmark removed successfully.' };
  },
};
