import request from 'supertest';
import app from '../src/app';
import { signTestToken } from './helpers/token';
import { db } from '../src/db/client';
import { jobs, users } from '../src/db/schema';
import { bookmarkService } from '../src/modules/bookmarks/bookmark.service';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

describe('Bookmark routes', () => {
  it('returns 401 for GET /api/v1/bookmarks/my-bookmarks without token', async () => {
    const response = await request(app).get('/api/v1/bookmarks/my-bookmarks?page=1&limit=10');

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('message', 'Unauthorized');
  });

  it('returns 403 for GET /api/v1/bookmarks/my-bookmarks with EMPLOYER token', async () => {
    const token = signTestToken({
      userId: 'employer-id',
      email: 'employer@test.com',
      accountType: 'EMPLOYER',
    });

    const response = await request(app)
      .get('/api/v1/bookmarks/my-bookmarks?page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('message', 'Forbidden');
  });
});

// Saved jobs against the in-memory PostgreSQL database
describe('Bookmark service (database)', () => {
  beforeAll(startTestDatabase);
  afterEach(resetTestDatabase);
  afterAll(stopTestDatabase);

  async function seed() {
    const [employer, candidate] = await db.insert(users).values([
      { email: 'e@x.test', passwordHash: 'x', accountType: 'EMPLOYER', firstName: 'E', lastName: 'R' },
      { email: 'c@x.test', passwordHash: 'x', accountType: 'TALENT', firstName: 'C', lastName: 'D' },
    ]).returning();
    const [job] = await db.insert(jobs).values({ employerId: employer!.id, title: 'Analyst', description: 'd', employmentType: 'FULL_TIME', department: 'FINANCE', tags: ['Secret'] }).returning();
    return { employer: employer!, candidate: candidate!, job: job! };
  }

  it('saves, lists and removes a job', async () => {
    const { employer, candidate, job } = await seed();
    const { bookmark } = await bookmarkService.create(candidate.id, { jobId: job.id });
    expect(bookmark).toMatchObject({ _id: bookmark.id, candidateId: candidate.id, jobId: job.id });
    await expect(bookmarkService.create(candidate.id, { jobId: job.id })).rejects.toMatchObject({ statusCode: 409 });
    await expect(bookmarkService.create(employer.id, { jobId: job.id })).rejects.toMatchObject({ statusCode: 403 });
    await expect(bookmarkService.create(candidate.id, { jobId: 'bad' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(bookmarkService.create(candidate.id, { jobId: '00000000-0000-4000-8000-000000000000' })).rejects.toMatchObject({ statusCode: 404 });

    const list = await bookmarkService.getMyBookmarks(candidate.id, 1, 10);
    expect(list.pagination).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    expect(list.bookmarks[0]).toMatchObject({ _id: bookmark.id, jobId: { _id: job.id, title: 'Analyst' } });
    expect(list.bookmarks[0]!.jobId).not.toHaveProperty('tags');

    expect(await bookmarkService.remove(candidate.id, job.id)).toEqual({ message: 'Bookmark removed successfully.' });
    await expect(bookmarkService.remove(candidate.id, job.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});
