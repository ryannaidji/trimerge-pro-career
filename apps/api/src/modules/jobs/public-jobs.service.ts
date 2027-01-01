import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client';
import { employerProfiles, jobs, type JobRow } from '../../db/schema';
import { publicJob, withId } from '../../db/mappers';
import { AppError } from '../../utils/app-error';
import { assertId, jobListFilters, pageParams } from './job.service';

/** Add the employer's public company name and logo to each job (#53). Tags are never included. */
async function withCompany(rows: JobRow[]) {
  const ids = [...new Set(rows.map((j) => j.employerId))];
  const profiles = ids.length
    ? await db
        .select({ userId: employerProfiles.userId, logoUrl: employerProfiles.logoUrl })
        .from(employerProfiles)
        .where(inArray(employerProfiles.userId, ids))
    : [];
  const byUser = new Map(profiles.map((p) => [p.userId, p]));
  return rows.map((j) => {
    const company = byUser.get(j.employerId);
    // TriMerge is the only company on the platform; an older employer profile may still hold a logo
    return { ...withId(publicJob(j)), company: { name: 'TriMerge', logoUrl: company?.logoUrl ?? undefined } };
  });
}

export const publicJobService = {
  async list(raw: unknown) {
    const { query, conditions, orderBy } = jobListFilters(raw);
    const { page, limit, offset } = pageParams(query.page, query.limit, 10);
    conditions.push(eq(jobs.status, 'OPEN'));
    const where = and(...conditions);

    const [rows, total] = await Promise.all([
      db.select().from(jobs).where(where).orderBy(...orderBy).offset(offset).limit(limit),
      db.$count(jobs, where),
    ]);

    return {
      jobs: await withCompany(rows),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(id: string) {
    assertId(id);
    const [job] = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.status, 'OPEN'))).limit(1);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    return { job: (await withCompany([job]))[0] };
  },
};
