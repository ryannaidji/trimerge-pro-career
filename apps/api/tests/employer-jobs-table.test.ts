// Employer portal jobs table (phase 2): query parsing, tag normalisation and the PostgreSQL queries. Author: Ryan Naidji
import { eq } from 'drizzle-orm';
import { myJobsQuerySchema, renameTagSchema, updateJobSchema } from '../src/modules/jobs/job.schemas';
import { jobService, normalizeTags } from '../src/modules/jobs/job.service';
import { db } from '../src/db/client';
import { applications, jobs, users } from '../src/db/schema';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

describe('my-jobs query', () => {
  it('uses defaults', () => {
    expect(myJobsQuerySchema.parse({})).toMatchObject({ page: 1, limit: 20, sort: 'newest' });
  });

  it('accepts a comma-separated status list in any case', () => {
    expect(myJobsQuerySchema.parse({ status: 'open, draft,OPEN' }).status).toEqual(['OPEN', 'DRAFT']);
  });

  it('rejects unknown statuses, sorts and oversized pages', () => {
    expect(myJobsQuerySchema.safeParse({ status: 'OPEN,ARCHIVED' }).success).toBe(false);
    expect(myJobsQuerySchema.safeParse({ sort: 'salary' }).success).toBe(false);
    expect(myJobsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('job tags', () => {
  it('merges duplicates without case and trims spaces', () => {
    expect(normalizeTags(['Federal', ' federal ', 'Q4  Hiring', ''])).toEqual(['Federal', 'Q4 Hiring']);
  });

  it('limits tag length and count', () => {
    expect(updateJobSchema.safeParse({ tags: ['x'.repeat(41)] }).success).toBe(false);
    expect(updateJobSchema.safeParse({ tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }).success).toBe(false);
    expect(renameTagSchema.safeParse({ name: '  ' }).success).toBe(false);
  });
});

// ── Database-backed service tests (in-memory PostgreSQL) ─────────────────────

describe('employer jobs service', () => {
  beforeAll(startTestDatabase);
  afterEach(resetTestDatabase);
  afterAll(stopTestDatabase);

  async function makeUser(email: string, accountType: 'TALENT' | 'EMPLOYER') {
    const [u] = await db.insert(users).values({ email, passwordHash: 'x', accountType, firstName: 'A', lastName: 'B', status: 'ACTIVE' }).returning();
    return u!;
  }

  async function makeJob(employerId: string, title: string, extra: Partial<typeof jobs.$inferInsert> = {}) {
    const [j] = await db.insert(jobs).values({ employerId, title, description: 'd', employmentType: 'FULL_TIME', department: 'FINANCE', ...extra }).returning();
    return j!;
  }

  it('creates a job with normalised tags and returns ids as strings', async () => {
    const employer = await makeUser('e@x.test', 'EMPLOYER');
    const { job } = await jobService.create(employer.id, {
      title: 'Analyst', description: 'Desc', employmentType: 'FULL_TIME', department: 'FINANCE', skills: ['SQL'], tags: ['Q4', ' q4 ', 'Federal'],
    } as never);
    expect(job).toMatchObject({ _id: job!.id, employerId: employer.id, status: 'OPEN', tags: ['Q4', 'Federal'], skills: ['SQL'] });
    // Candidates and visitors never see tags
    const read = await jobService.getById(job!.id);
    expect(read.job).not.toHaveProperty('tags');
    await expect(jobService.getById('not-a-uuid')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('lists my jobs with filters, sort and candidate counts', async () => {
    const employer = await makeUser('e@x.test', 'EMPLOYER');
    const other = await makeUser('o@x.test', 'EMPLOYER');
    const c1 = await makeUser('c1@x.test', 'TALENT');
    const c2 = await makeUser('c2@x.test', 'TALENT');
    const a = await makeJob(employer.id, 'beta engineer', { tags: ['Federal'], location: 'Austin, TX', createdAt: new Date('2026-01-01') });
    const b = await makeJob(employer.id, 'Alpha analyst', { status: 'DRAFT', createdAt: new Date('2026-02-01') });
    await makeJob(other.id, 'Alpha other');
    await db.insert(applications).values([
      { jobId: a.id, candidateId: c1.id },
      { jobId: a.id, candidateId: c2.id, status: 'REVIEWED' },
    ]);

    const all = await jobService.getMyJobs(employer.id, { page: 1, limit: 20, sort: 'newest' });
    expect(all.jobs.map((j) => j.id)).toEqual([b.id, a.id]);
    expect(all.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect(all.jobs[1]).toMatchObject({ _id: a.id, tags: ['Federal'], candidates: { total: 2, new: 1 } });
    expect(all.jobs[0]!.candidates).toEqual({ total: 0, new: 0 });

    const byTitle = await jobService.getMyJobs(employer.id, { page: 1, limit: 20, sort: 'title' });
    expect(byTitle.jobs.map((j) => j.title)).toEqual(['Alpha analyst', 'beta engineer']);

    const filtered = await jobService.getMyJobs(employer.id, { page: 1, limit: 20, sort: 'newest', status: ['OPEN'], search: 'ENGINE', location: 'austin', tag: 'federal' });
    expect(filtered.jobs.map((j) => j.id)).toEqual([a.id]);
    const none = await jobService.getMyJobs(employer.id, { page: 1, limit: 20, sort: 'newest', search: '%' });
    expect(none.pagination.total).toBe(0);

    const stats = await jobService.getEmployerStats(employer.id);
    expect(stats.stats).toEqual({ totalJobs: 2, openJobs: 1, closedJobs: 0, draftJobs: 1 });
  });

  it('lists, renames and deletes tags across my jobs only', async () => {
    const employer = await makeUser('e@x.test', 'EMPLOYER');
    const other = await makeUser('o@x.test', 'EMPLOYER');
    const a = await makeJob(employer.id, 'A', { tags: ['Federal', 'Q4'] });
    const b = await makeJob(employer.id, 'B', { tags: ['q4', 'Remote'] });
    const o = await makeJob(other.id, 'O', { tags: ['Q4'] });

    const { tags } = await jobService.listTags(employer.id);
    expect(tags.map((t) => [t.name, t.jobs])).toEqual([['Federal', 1], ['Q4', 2], ['Remote', 1]]);
    expect(tags[0]!.lastUsed).toBeInstanceOf(Date);

    // Renaming into an existing tag merges them
    expect(await jobService.renameTag(employer.id, 'REMOTE', 'q4')).toEqual({ tag: { name: 'q4', jobs: 1 } });
    const [rb] = await db.select().from(jobs).where(eq(jobs.id, b.id));
    expect(rb!.tags).toEqual(['q4']);
    expect(await jobService.renameTag(employer.id, 'federal', 'Gov  Contracts')).toEqual({ tag: { name: 'Gov  Contracts', jobs: 1 } });
    const [ra] = await db.select().from(jobs).where(eq(jobs.id, a.id));
    expect(ra!.tags).toEqual(['Gov Contracts', 'Q4']);

    expect(await jobService.deleteTag(employer.id, 'Q4')).toEqual({ message: 'Tag removed', jobs: 2 });
    const [ro] = await db.select().from(jobs).where(eq(jobs.id, o.id));
    expect(ro!.tags).toEqual(['Q4']);
    await expect(jobService.deleteTag(employer.id, 'Q4')).rejects.toMatchObject({ statusCode: 404 });
    await expect(jobService.renameTag(employer.id, 'missing', 'x')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('updates and deletes only the owner\'s jobs', async () => {
    const employer = await makeUser('e@x.test', 'EMPLOYER');
    const other = await makeUser('o@x.test', 'EMPLOYER');
    const job = await makeJob(employer.id, 'A');
    const { job: updated } = await jobService.update(employer.id, job.id, { title: 'B', tags: ['x', 'X'] } as never);
    expect(updated).toMatchObject({ id: job.id, title: 'B', tags: ['x'] });
    await expect(jobService.update(other.id, job.id, { title: 'C' } as never)).rejects.toMatchObject({ statusCode: 403 });
    await expect(jobService.remove(other.id, job.id)).rejects.toMatchObject({ statusCode: 403 });
    expect(await jobService.remove(employer.id, job.id)).toEqual({ message: 'Job deleted successfully.' });
    await expect(jobService.getById(job.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});
