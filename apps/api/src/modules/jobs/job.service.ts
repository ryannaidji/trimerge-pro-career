import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client';
import { applications, jobs, users, type JobRow } from '../../db/schema';
import { isUuid, likePattern, publicJob } from '../../db/mappers';
import { AppError } from '../../utils/app-error';
import { formatJob } from '../../utils/response-formatters';
import { CreateJobInput, UpdateJobInput, ListJobsQuery, MyJobsQuery } from './job.schemas';

// Tags are compared without case; the first spelling is kept
export function normalizeTags(tags: string[] | undefined): string[] | undefined {
  if (!tags) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

// Same 100-character cap the old regex filters had
const searchPattern = (value: string) => likePattern(value.slice(0, 100));

// Ids from the URL or the token: the old CastError handler answered 400 for malformed ids
export function assertId(id: unknown): asserts id is string {
  if (!isUuid(id)) throw new AppError('Invalid identifier', 400);
}

// Query strings reach some services unparsed; fall back to the defaults the Zod schemas declare
export function pageParams(page: unknown, limit: unknown, defaultLimit: number, maxLimit = Number.MAX_SAFE_INTEGER) {
  const p = Math.floor(Number(page));
  const l = Math.floor(Number(limit));
  const safePage = Number.isFinite(p) && p >= 1 ? p : 1;
  const safeLimit = Number.isFinite(l) && l >= 1 ? Math.min(l, maxLimit) : defaultLimit;
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

// Keyword filter shared by the job lists: title, description or any skill, without case
export function jobKeywordFilter(search: string): SQL {
  const pattern = searchPattern(search);
  return or(
    ilike(jobs.title, pattern),
    ilike(jobs.description, pattern),
    sql`EXISTS (SELECT 1 FROM unnest(${jobs.skills}) AS s(skill) WHERE s.skill ILIKE ${pattern})`,
  )!;
}

export function jobLocationFilter(location: string): SQL {
  return ilike(jobs.location, searchPattern(location));
}

// The job has this tag (any case)
const hasTag = (tag: string) =>
  sql`EXISTS (SELECT 1 FROM unnest(${jobs.tags}) AS t(tag) WHERE lower(t.tag) = lower(${tag}))`;

// Salaries are whole numbers in the database
const roundSalary = (value: number | undefined) => (value === undefined ? undefined : Math.round(value));

function jobValues(input: Partial<CreateJobInput>) {
  const { tags, salaryMin, salaryMax, ...rest } = input;
  return {
    ...rest,
    ...(salaryMin !== undefined && { salaryMin: roundSalary(salaryMin) }),
    ...(salaryMax !== undefined && { salaryMax: roundSalary(salaryMax) }),
    ...(tags && { tags: normalizeTags(tags) }),
  };
}

async function findJob(jobId: string) {
  assertId(jobId);
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) throw new AppError('Job not found', 404);
  return job;
}

export const jobService = {
  async create(employerId: string, input: CreateJobInput) {
    assertId(employerId);
    const [user] = await db.select({ accountType: users.accountType }).from(users).where(eq(users.id, employerId)).limit(1);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'EMPLOYER') {
      throw new AppError('Forbidden', 403);
    }

    const [job] = await db
      .insert(jobs)
      .values({ ...jobValues(input), employerId, status: input.status ?? 'OPEN' } as typeof jobs.$inferInsert)
      .returning();

    // The employer who created the job sees its tags
    return { job: formatJob(job) };
  },

  async list(query: ListJobsQuery) {
    const { status, employmentType, department, location, search } = query;
    const { page, limit, offset } = pageParams(query.page, query.limit, 10);

    const conditions: SQL[] = [];
    if (status) conditions.push(eq(jobs.status, status));
    if (employmentType) conditions.push(eq(jobs.employmentType, employmentType));
    if (department) conditions.push(eq(jobs.department, department));
    if (location) conditions.push(jobLocationFilter(location));
    if (search) conditions.push(jobKeywordFilter(search));
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, total] = await Promise.all([
      db.select().from(jobs).where(where).orderBy(desc(jobs.createdAt), desc(jobs.id)).offset(offset).limit(limit),
      db.$count(jobs, where),
    ]);

    return {
      jobs: rows.map((job) => formatJob(publicJob(job))),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(id: string) {
    const job = await findJob(id);
    return { job: formatJob(publicJob(job)) };
  },

  async update(employerId: string, jobId: string, input: UpdateJobInput) {
    const job = await findJob(jobId);

    if (job.employerId !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    const values = jobValues(input);
    if (!Object.keys(values).length) return { job: formatJob(job) };

    const [updated] = await db.update(jobs).set(values as Partial<JobRow>).where(eq(jobs.id, job.id)).returning();

    return { job: formatJob(updated) };
  },

  async remove(employerId: string, jobId: string) {
    const job = await findJob(jobId);

    if (job.employerId !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    await db.delete(jobs).where(eq(jobs.id, job.id));

    return { message: 'Job deleted successfully.' };
  },

  // Employer portal jobs table: filters, sort and candidate counts (All / New) per job
  async getMyJobs(employerId: string, query: MyJobsQuery) {
    assertId(employerId);
    const { page, limit, status, search, location, tag, sort } = query;

    const conditions: SQL[] = [eq(jobs.employerId, employerId)];
    if (status?.length) conditions.push(inArray(jobs.status, status));
    if (search) conditions.push(ilike(jobs.title, searchPattern(search)));
    if (location) conditions.push(jobLocationFilter(location));
    if (tag) conditions.push(hasTag(tag));
    const where = and(...conditions);

    // Title sort ignores case, as the old case-insensitive collation did
    const order =
      sort === 'oldest'
        ? [asc(jobs.createdAt), asc(jobs.id)]
        : sort === 'title'
          ? [asc(sql`lower(${jobs.title})`), desc(jobs.createdAt), desc(jobs.id)]
          : [desc(jobs.createdAt), desc(jobs.id)];

    const [rows, total] = await Promise.all([
      db.select().from(jobs).where(where).orderBy(...order).offset((page - 1) * limit).limit(limit),
      db.$count(jobs, where),
    ]);

    // One grouped query for the whole page instead of one request per job
    const counts = rows.length
      ? await db
          .select({
            jobId: applications.jobId,
            total: count(),
            new: sql<number>`count(*) FILTER (WHERE ${applications.status} = 'PENDING')`.mapWith(Number),
          })
          .from(applications)
          .where(inArray(applications.jobId, rows.map((j) => j.id)))
          .groupBy(applications.jobId)
      : [];
    const byJob = new Map(counts.map((c) => [c.jobId, c]));

    return {
      jobs: rows.map((job) => {
        const c = byJob.get(job.id);
        return { ...formatJob(job), candidates: { total: c?.total ?? 0, new: c?.new ?? 0 } };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Tags used on the employer's jobs, with how many jobs carry each one
  async listTags(employerId: string) {
    assertId(employerId);
    const used = db
      .select({
        tag: sql<string>`unnest(${jobs.tags})`.as('tag'),
        createdAt: jobs.createdAt,
        updatedAt: jobs.updatedAt,
      })
      .from(jobs)
      .where(eq(jobs.employerId, employerId))
      .as('used');

    const rows = await db
      .select({
        // Spelling of the oldest job that uses the tag
        name: sql<string>`(array_agg(${used.tag} ORDER BY ${used.createdAt}))[1]`,
        jobs: count(),
        lastUsed: sql<Date>`max(${used.updatedAt})`.mapWith(jobs.updatedAt),
      })
      .from(used)
      .groupBy(sql`lower(${used.tag})`)
      .orderBy(sql`lower(${used.tag})`);

    return { tags: rows.map((r) => ({ name: r.name, jobs: r.jobs, lastUsed: r.lastUsed })) };
  },

  // Rename a tag on every job of this employer (merges into an existing tag of the new name)
  async renameTag(employerId: string, from: string, to: string) {
    assertId(employerId);
    const next = to.trim().replace(/\s+/g, ' ');
    // Replace the tag in place, then keep the first of any tags that are now equal without case
    const renamed = await db
      .update(jobs)
      .set({
        tags: sql`ARRAY(
          SELECT d.tag FROM (
            SELECT DISTINCT ON (lower(r.tag)) r.tag, r.ord FROM (
              SELECT CASE WHEN lower(u.tag) = lower(${from}) THEN ${next}::text ELSE u.tag END AS tag, u.ord
              FROM unnest(${jobs.tags}) WITH ORDINALITY AS u(tag, ord)
            ) r
            ORDER BY lower(r.tag), r.ord
          ) d
          ORDER BY d.ord
        )`,
      })
      .where(and(eq(jobs.employerId, employerId), hasTag(from)))
      .returning({ id: jobs.id });

    if (!renamed.length) throw new AppError('Tag not found', 404);
    return { tag: { name: to.trim(), jobs: renamed.length } };
  },

  // Remove a tag from every job of this employer; the jobs themselves are kept
  async deleteTag(employerId: string, name: string) {
    assertId(employerId);
    const updated = await db
      .update(jobs)
      .set({
        tags: sql`ARRAY(
          SELECT u.tag FROM unnest(${jobs.tags}) WITH ORDINALITY AS u(tag, ord)
          WHERE lower(u.tag) <> lower(${name})
          ORDER BY u.ord
        )`,
      })
      .where(and(eq(jobs.employerId, employerId), hasTag(name)))
      .returning({ id: jobs.id });

    if (!updated.length) throw new AppError('Tag not found', 404);
    return { message: 'Tag removed', jobs: updated.length };
  },

  async getEmployerStats(employerId: string) {
    assertId(employerId);
    const byStatus = (status: JobRow['status']) =>
      sql<number>`count(*) FILTER (WHERE ${jobs.status} = ${status})`.mapWith(Number);

    const [stats] = await db
      .select({
        totalJobs: count(),
        openJobs: byStatus('OPEN'),
        closedJobs: byStatus('CLOSED'),
        draftJobs: byStatus('DRAFT'),
      })
      .from(jobs)
      .where(eq(jobs.employerId, employerId));

    return {
      stats: {
        totalJobs: stats?.totalJobs ?? 0,
        openJobs: stats?.openJobs ?? 0,
        closedJobs: stats?.closedJobs ?? 0,
        draftJobs: stats?.draftJobs ?? 0,
      },
    };
  },
};
