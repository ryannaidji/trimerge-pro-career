import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client';
import { applications, jobs, users, type JobRow } from '../../db/schema';
import { isUuid, likePattern, publicJob } from '../../db/mappers';
import { AppError } from '../../utils/app-error';
import { formatJob } from '../../utils/response-formatters';
import { CreateJobInput, UpdateJobInput, ListJobsQuery, MyJobsQuery, listJobsQuerySchema } from './job.schemas';
import { parsePlace } from '../locations/geo';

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

// ── Browse jobs filters (docs/job-search-filters.md) ──────────────────────────
const DEFAULT_RADIUS_MILES = 25;
// Pay per year: hours x 2,080, days x 260, weeks x 52, months x 12
const yearlyPay = sql`(COALESCE(${jobs.salaryMax}, ${jobs.salaryMin}) * CASE ${jobs.payRate}
  WHEN 'HOUR' THEN 2080 WHEN 'DAY' THEN 260 WHEN 'WEEK' THEN 52 WHEN 'MONTH' THEN 12 ELSE 1 END)`;
const milesFrom = (lat: number, lng: number) => sql`(3958.8 * 2 * asin(sqrt(
  power(sin(radians(${jobs.latitude} - ${lat}) / 2), 2) +
  cos(radians(${lat})) * cos(radians(${jobs.latitude})) * power(sin(radians(${jobs.longitude} - ${lng}) / 2), 2))))`;

/** Where: "Remote", a state, or a city with a radius (falls back to matching the text). */
function whereFilter(location: string, radius: number | undefined): SQL {
  if (/^remote$/i.test(location.trim())) return or(eq(jobs.locationType, 'REMOTE'), jobLocationFilter('remote'))!;
  const place = parsePlace(location);
  if (place && !place.city) return or(eq(jobs.locationState, place.state), jobLocationFilter(location))!;
  if (place?.lat !== undefined && place.lng !== undefined) {
    const miles = Math.max(radius ?? DEFAULT_RADIUS_MILES, 1); // 0 ("exact location") = the same city
    return or(sql`${jobs.latitude} IS NOT NULL AND ${milesFrom(place.lat, place.lng)} <= ${miles}`, jobLocationFilter(place.city!))!;
  }
  return jobLocationFilter(location);
}

/** Read the list query (raw strings from the URL) and build the shared filter conditions and order. */
export function jobListFilters(raw: unknown): { query: ListJobsQuery; conditions: SQL[]; orderBy: SQL[] } {
  // page and limit stay lenient (pageParams below), as before
  const parsed = listJobsQuerySchema.omit({ page: true, limit: true }).safeParse(raw ?? {});
  if (!parsed.success) throw new AppError('Invalid search filters', 400);
  const r = (raw ?? {}) as { page?: unknown; limit?: unknown };
  const q = { ...parsed.data, page: r.page, limit: r.limit } as unknown as ListJobsQuery;
  const conditions: SQL[] = [];
  if (q.employmentType) conditions.push(eq(jobs.employmentType, q.employmentType));
  if (q.department) conditions.push(eq(jobs.department, q.department));
  if (q.location) conditions.push(whereFilter(q.location, q.radius));
  if (q.search) conditions.push(jobKeywordFilter(q.search));
  if (q.experienceLevel) conditions.push(eq(jobs.experienceLevel, q.experienceLevel));
  if (q.payMin) conditions.push(sql`${yearlyPay} >= ${q.payMin}`);
  if (q.postedWithin) conditions.push(sql`${jobs.createdAt} >= now() - make_interval(days => ${q.postedWithin})`);

  // Sort: "date" = newest first. "relevance" (default) = title matches first, then skill matches,
  // then the closest jobs when a city is searched, then newest.
  const newest = [desc(jobs.createdAt), desc(jobs.id)];
  const orderBy: SQL[] = [];
  if (q.sort !== 'date') {
    if (q.search) {
      const pattern = searchPattern(q.search);
      orderBy.push(sql`CASE WHEN ${jobs.title} ILIKE ${pattern} THEN 0
        WHEN EXISTS (SELECT 1 FROM unnest(${jobs.skills}) AS s(skill) WHERE s.skill ILIKE ${pattern}) THEN 1 ELSE 2 END`);
    }
    const place = q.location ? parsePlace(q.location) : null;
    if (place?.lat !== undefined && place.lng !== undefined) orderBy.push(sql`${milesFrom(place.lat, place.lng)} ASC NULLS LAST`);
  }
  orderBy.push(...newest);
  return { query: q, conditions, orderBy };
}

/** Coordinates and state for a job location, or nulls when it is not a known US place. */
export function geoColumns(location: string | null | undefined) {
  const place = parsePlace(location);
  return { latitude: place?.lat ?? null, longitude: place?.lng ?? null, locationState: place?.state ?? null };
}

/** Fill coordinates for jobs saved before they were computed (run at startup; cheap, local data). */
export async function backfillJobCoordinates() {
  const rows = await db.select({ id: jobs.id, location: jobs.location }).from(jobs)
    .where(sql`${jobs.location} IS NOT NULL AND ${jobs.locationState} IS NULL AND ${jobs.latitude} IS NULL`);
  let updated = 0;
  for (const row of rows) {
    const geo = geoColumns(row.location);
    if (!geo.locationState) continue;
    await db.update(jobs).set(geo).where(eq(jobs.id, row.id));
    updated++;
  }
  return updated;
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
    ...(rest.location !== undefined && geoColumns(rest.location)),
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

  async list(raw: unknown) {
    const { query, conditions, orderBy } = jobListFilters(raw);
    const { page, limit, offset } = pageParams(query.page, query.limit, 10);
    if (query.status) conditions.push(eq(jobs.status, query.status));
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, total] = await Promise.all([
      db.select().from(jobs).where(where).orderBy(...orderBy).offset(offset).limit(limit),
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
