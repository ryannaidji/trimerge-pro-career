import request from 'supertest';
import app from '../src/app';
import { signTestToken } from './helpers/token';
import { db } from '../src/db/client';
import { employerProfiles, jobs, users } from '../src/db/schema';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

describe('Job routes', () => {
  it('returns 401 for POST /api/v1/jobs without token', async () => {
    const response = await request(app).post('/api/v1/jobs').send({});

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('message', 'Unauthorized');
  });

  it('returns 403 for POST /api/v1/jobs with TALENT token', async () => {
    const token = signTestToken({
      userId: 'talent-id',
      email: 'talent@test.com',
      accountType: 'TALENT',
    });

    const response = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('message', 'Forbidden');
  });
});

// Public and candidate job listings against the in-memory PostgreSQL database
describe('Job listings (database)', () => {
  beforeAll(startTestDatabase);
  afterEach(resetTestDatabase);
  afterAll(stopTestDatabase);

  async function seed() {
    const [employer] = await db.insert(users).values({ email: 'e@x.test', passwordHash: 'x', accountType: 'EMPLOYER', firstName: 'E', lastName: 'R' }).returning();
    await db.insert(employerProfiles).values({ userId: employer!.id, companyName: 'TriMerge', logoUrl: 'https://logo.test/l.png' });
    const base = { employerId: employer!.id, description: 'Build things', employmentType: 'FULL_TIME' as const, department: 'FINANCE' as const, tags: ['Secret'] };
    const [a, b, c] = await db.insert(jobs).values([
      { ...base, title: 'Data Analyst', skills: ['PostgreSQL', 'Excel'], location: 'Austin, TX', createdAt: new Date('2026-01-01') },
      { ...base, title: 'Engineer', description: 'Python backend', employmentType: 'CONTRACT', createdAt: new Date('2026-02-01') },
      { ...base, title: 'Closed role', status: 'CLOSED', createdAt: new Date('2026-03-01') },
    ]).returning();
    return { a: a!, b: b!, c: c! };
  }

  it('lists open jobs with filters, pagination, company and no tags', async () => {
    const { a, b } = await seed();
    const res = await request(app).get('/api/v1/public/jobs?page=1&limit=10');
    expect(res.status).toBe(200);
    expect(res.body.jobs.map((j: { _id: string }) => j._id)).toEqual([b.id, a.id]);
    expect(res.body.pagination).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
    expect(res.body.jobs[0]).toMatchObject({ id: b.id, employerId: a.employerId, company: { name: 'TriMerge', logoUrl: 'https://logo.test/l.png' } });
    expect(res.body.jobs[0]).not.toHaveProperty('tags');

    const bySkill = await request(app).get('/api/v1/public/jobs?search=postgres');
    expect(bySkill.body.jobs.map((j: { id: string }) => j.id)).toEqual([a.id]);
    const byText = await request(app).get('/api/v1/public/jobs?search=PYTHON&employmentType=CONTRACT');
    expect(byText.body.jobs.map((j: { id: string }) => j.id)).toEqual([b.id]);
    const byLocation = await request(app).get('/api/v1/public/jobs?location=austin&department=FINANCE');
    expect(byLocation.body.pagination.total).toBe(1);
    const page2 = await request(app).get('/api/v1/public/jobs?page=2&limit=1');
    expect(page2.body.jobs.map((j: { id: string }) => j.id)).toEqual([a.id]);
    expect(page2.body.pagination).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  it('returns one open job, 404 for closed or unknown jobs and 400 for malformed ids', async () => {
    const { a, c } = await seed();
    const ok = await request(app).get(`/api/v1/public/jobs/${a.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.job).toMatchObject({ _id: a.id, title: 'Data Analyst' });
    expect(ok.body.job).not.toHaveProperty('tags');
    expect((await request(app).get(`/api/v1/public/jobs/${c.id}`)).status).toBe(404);
    expect((await request(app).get('/api/v1/public/jobs/not-an-id')).status).toBe(400);
  });

  it('lists all jobs for signed-in users without tags', async () => {
    await seed();
    const token = signTestToken({ userId: '00000000-0000-4000-8000-000000000001', email: 't@x.test', accountType: 'TALENT' });
    const res = await request(app).get('/api/v1/jobs?page=1&limit=10&status=CLOSED').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveLength(1);
    expect(res.body.jobs[0]).not.toHaveProperty('tags');
  });
});
