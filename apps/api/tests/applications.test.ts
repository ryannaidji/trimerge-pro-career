import request from 'supertest';
import app from '../src/app';
import { signTestToken } from './helpers/token';
import { db } from '../src/db/client';
import * as schema from '../src/db/schema';
import * as mailgun from '../src/lib/mailgun';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

describe('Application routes', () => {
  it('returns 401 for GET /api/v1/applications/my-applications without token', async () => {
    const response = await request(app).get('/api/v1/applications/my-applications?page=1&limit=10');

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('message', 'Unauthorized');
  });

  it('returns 403 for GET /api/v1/applications/my-applications with EMPLOYER token', async () => {
    const token = signTestToken({
      userId: 'employer-id',
      email: 'employer@test.com',
      accountType: 'EMPLOYER',
    });

    const response = await request(app)
      .get('/api/v1/applications/my-applications?page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('message', 'Forbidden');
  });

  it('returns 403 for GET /api/v1/applications/job/:jobId with TALENT token', async () => {
    const token = signTestToken({
      userId: 'talent-id',
      email: 'talent@test.com',
      accountType: 'TALENT',
    });

    const response = await request(app)
      .get('/api/v1/applications/job/job-id-123?page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('message', 'Forbidden');
  });
});

// Applying, the candidate's list, employer updates and the private interest mark, on an in-memory
// PostgreSQL database (PGlite). Emails are mocked.
describe('Applications on PostgreSQL', () => {
  let statusEmail: jest.SpyInstance;
  let candidateToken: string;
  let employerToken: string;
  let otherEmployerToken: string;
  let candidateId: string;
  let jobId: string;

  beforeAll(startTestDatabase);
  afterAll(stopTestDatabase);
  afterEach(resetTestDatabase);

  beforeEach(async () => {
    jest.spyOn(mailgun, 'sendNewApplicationNotificationEmail').mockResolvedValue(undefined);
    statusEmail = jest.spyOn(mailgun, 'sendApplicationStatusUpdatedEmail').mockResolvedValue(undefined);

    const user = async (email: string, accountType: 'EMPLOYER' | 'TALENT') => {
      const [row] = await db.insert(schema.users)
        .values({ email, accountType, passwordHash: 'x', status: 'ACTIVE', firstName: 'Ann', lastName: 'Lee' })
        .returning();
      return row!;
    };
    const employer = await user('recruiter@test.com', 'EMPLOYER');
    const other = await user('other@test.com', 'EMPLOYER');
    const candidate = await user('ann@test.com', 'TALENT');
    candidateId = candidate.id;
    await db.insert(schema.candidateProfiles).values({ userId: candidate.id, skills: ['Python'] });
    const [job] = await db.insert(schema.jobs).values({
      employerId: employer.id, title: 'Analyst', description: 'd', employmentType: 'FULL_TIME', department: 'FINANCE',
      tags: ['secret-tag'],
    }).returning();
    jobId = job!.id;

    candidateToken = signTestToken({ userId: candidate.id, email: candidate.email, accountType: 'TALENT' });
    employerToken = signTestToken({ userId: employer.id, email: employer.email, accountType: 'EMPLOYER' });
    otherEmployerToken = signTestToken({ userId: other.id, email: other.email, accountType: 'EMPLOYER' });
  });

  const apply = (body: Record<string, unknown> = { jobId }) =>
    request(app).post('/api/v1/applications').set('Authorization', `Bearer ${candidateToken}`).send(body);

  it('applies once and refuses a second application with 409', async () => {
    const first = await apply({ jobId, coverLetter: 'Hello' });
    expect(first.status).toBe(201);
    expect(first.body.application).toMatchObject({ jobId, candidateId, status: 'PENDING', coverLetter: 'Hello', coverLetterParsingStatus: 'SUCCESS' });
    expect(first.body.application._id).toBe(first.body.application.id);
    expect(first.body.application.job).toMatchObject({ _id: jobId, id: jobId, title: 'Analyst' });
    expect(first.body.application.job.tags).toBeUndefined();
    expect(first.body.application).not.toHaveProperty('interest');

    const second = await apply();
    expect(second.status).toBe(409);
    expect(second.body.message).toBe('You have already applied to this job');
  });

  it('enforces the U.S. citizenship rule and rejects unknown jobs', async () => {
    await db.update(schema.jobs).set({ usCitizenRequired: true });
    expect((await apply()).body.message).toBe('Please confirm whether you are a U.S. citizen');
    const refused = await apply({ jobId, isUsCitizen: 'false' });
    expect(refused.status).toBe(403);
    expect((await apply({ jobId, isUsCitizen: 'true' })).body.application.isUsCitizen).toBe(true);

    expect((await apply({ jobId: '00000000-0000-4000-8000-000000000009' })).status).toBe(404);
    expect((await apply({ jobId: 'not-an-id' })).status).toBe(400);
  });

  it('keeps the employer interest private and sends an email on status change', async () => {
    const created = await apply();
    const applicationId = created.body.application.id;

    const mark = await request(app).patch(`/api/v1/applications/${applicationId}/interest`)
      .set('Authorization', `Bearer ${employerToken}`).send({ interest: 'YES' });
    expect(mark.body).toEqual({ application: { id: applicationId, interest: 'YES' } });
    expect((await request(app).patch(`/api/v1/applications/${applicationId}/interest`)
      .set('Authorization', `Bearer ${otherEmployerToken}`).send({ interest: 'NO' })).status).toBe(403);

    const mine = await request(app).get('/api/v1/applications/my-applications').set('Authorization', `Bearer ${candidateToken}`);
    expect(mine.body.pagination).toMatchObject({ total: 1, totalPages: 1 });
    expect(mine.body.applications[0]).not.toHaveProperty('interest');
    expect(mine.body.applications[0].job).toMatchObject({ id: jobId, title: 'Analyst' });
    expect(mine.body.applications[0].employerId).toBe(mine.body.applications[0].job.employerId);

    const updated = await request(app).patch(`/api/v1/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${employerToken}`).send({ status: 'INTERVIEWING' });
    expect(updated.status).toBe(200);
    expect(updated.body.application).toMatchObject({ _id: applicationId, status: 'INTERVIEWING' });
    expect(updated.body.application).not.toHaveProperty('interest');
    expect(statusEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ann@test.com', status: 'Interviewing' }));

    expect((await request(app).patch(`/api/v1/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${otherEmployerToken}`).send({ status: 'HIRED' })).status).toBe(403);
  });

  it('lists the pipeline with stage counts and filters, and the candidate page', async () => {
    const created = await apply();
    const applicationId = created.body.application.id;
    const list = (query: string) => request(app).get(`/api/v1/applications/employer?${query}`).set('Authorization', `Bearer ${employerToken}`);

    const all = await list(`jobId=${jobId}`);
    expect(all.status).toBe(200);
    expect(all.body.counts).toMatchObject({ ALL: 1, PENDING: 1, HIRED: 0 });
    expect(all.body.applications[0]).toMatchObject({ id: applicationId, interest: null, candidate: { id: candidateId, name: 'Ann Lee', skills: ['Python'] } });
    expect((await list('interest=NONE')).body.counts.ALL).toBe(1);
    expect((await list('interest=YES')).body.counts.ALL).toBe(0);
    expect((await list('search=python')).body.counts.ALL).toBe(1);
    expect((await list('search=nobody')).body.counts.ALL).toBe(0);

    const page = await request(app).get(`/api/v1/applications/employer/${applicationId}`).set('Authorization', `Bearer ${employerToken}`);
    expect(page.body).toMatchObject({ application: { id: applicationId }, otherApplications: [], aiMatch: null });
    expect((await request(app).get(`/api/v1/applications/employer/${applicationId}`).set('Authorization', `Bearer ${otherEmployerToken}`)).status).toBe(404);

    const forJob = await request(app).get(`/api/v1/applications/job/${jobId}`).set('Authorization', `Bearer ${employerToken}`);
    expect(forJob.body.pagination.total).toBe(1);
    expect(forJob.body.applications[0].candidate.user).toMatchObject({ _id: candidateId, email: 'ann@test.com', profile: { firstName: 'Ann' } });
    expect(forJob.body.applications[0]).not.toHaveProperty('interest');
    expect(forJob.body.job.tags).toBeUndefined();
  });
});
