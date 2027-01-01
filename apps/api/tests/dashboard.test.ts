// Dashboard summaries and applicant lists against the in-memory PostgreSQL database.
// Author: Ryan Naidji
import { db } from '../src/db/client';
import { applications, bookmarks, candidateProfiles, jobs, users } from '../src/db/schema';
import { dashboardService } from '../src/modules/dashboard/dashboard.service';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function seed() {
  const [employer, other, c1, c2] = await db.insert(users).values([
    { email: 'e@x.test', passwordHash: 'x', accountType: 'EMPLOYER', firstName: 'E', lastName: 'R', status: 'ACTIVE' },
    { email: 'o@x.test', passwordHash: 'x', accountType: 'EMPLOYER', firstName: 'O', lastName: 'R', status: 'ACTIVE' },
    { email: 'c1@x.test', passwordHash: 'x', accountType: 'TALENT', firstName: 'Ann', lastName: 'Lee', status: 'ACTIVE' },
    { email: 'c2@x.test', passwordHash: 'x', accountType: 'TALENT', firstName: 'Bob', lastName: 'Ray', status: 'ACTIVE' },
  ]).returning();
  const base = { description: 'Analyse data with SQL', employmentType: 'FULL_TIME' as const, department: 'FINANCE' as const, tags: ['Secret'] };
  const [j1, j2, j3] = await db.insert(jobs).values([
    { ...base, employerId: employer!.id, title: 'Data Analyst', skills: ['SQL', 'Excel'] },
    { ...base, employerId: employer!.id, title: 'Draft role', status: 'DRAFT' },
    { ...base, employerId: other!.id, title: 'Other' },
  ]).returning();
  await db.insert(applications).values([
    { jobId: j1!.id, candidateId: c1!.id, interest: 'YES', resumeText: 'long text', createdAt: new Date('2026-01-01') },
    { jobId: j1!.id, candidateId: c2!.id, status: 'SHORTLISTED', createdAt: new Date('2026-01-02') },
    { jobId: j3!.id, candidateId: c1!.id, status: 'HIRED', createdAt: new Date('2026-01-03') },
  ]);
  await db.insert(bookmarks).values({ candidateId: c1!.id, jobId: j3!.id });
  return { employer: employer!, other: other!, c1: c1!, c2: c2!, j1: j1!, j2: j2!, j3: j3! };
}

it('summarises a candidate dashboard', async () => {
  const { c1, j3, employer } = await seed();
  const res = await dashboardService.getCandidateSummary(c1.id);
  expect(res.summary).toEqual({
    totalApplications: 2, pendingApplications: 1, reviewedApplications: 0, shortlistedApplications: 0,
    rejectedApplications: 0, hiredApplications: 1, totalBookmarks: 1,
  });
  expect(res.recentApplications[0]).toMatchObject({ jobId: j3.id, candidateId: c1.id, job: { _id: j3.id, id: j3.id, title: 'Other', skills: [] } });
  expect(res.recentApplications[0]).not.toHaveProperty('interest');
  expect(res.recentApplications[1]).not.toHaveProperty('resumeText');
  await expect(dashboardService.getCandidateSummary(employer.id)).rejects.toMatchObject({ statusCode: 403 });
});

it('summarises an employer dashboard and lists applicants of their jobs only', async () => {
  const { employer, other, c2, j1, j3 } = await seed();
  const summary = await dashboardService.getEmployerSummary(employer.id);
  expect(summary.summary).toEqual({
    totalJobs: 2, openJobs: 1, closedJobs: 0, draftJobs: 1, totalApplications: 2, pendingApplications: 1,
    reviewedApplications: 0, shortlistedApplications: 1, rejectedApplications: 0, hiredApplications: 0,
  });
  expect(summary.recentApplications.map((a) => a.candidateId)).toEqual([c2.id, expect.any(String)]);
  expect(summary.recentApplications[1]).not.toHaveProperty('interest');

  const recent = await dashboardService.getEmployerRecentApplications(employer.id);
  expect(recent.recentApplications).toHaveLength(2);

  const applicants = await dashboardService.getEmployerApplicants(employer.id, { page: 1, limit: 1, status: 'SHORTLISTED' });
  expect(applicants.pagination).toEqual({ page: 1, limit: 1, total: 1, totalPages: 1 });
  expect(applicants.applicants[0]).toMatchObject({
    status: 'SHORTLISTED',
    job: { _id: j1.id, title: 'Data Analyst' },
    candidate: { _id: c2.id, email: 'c2@x.test', profile: { firstName: 'Bob', lastName: 'Ray' } },
  });
  await expect(dashboardService.getEmployerApplicants(employer.id, { page: 1, limit: 10, jobId: j3.id })).rejects.toMatchObject({ statusCode: 403 });

  await expect(dashboardService.getEmployerApplicants(other.id, { page: 1, limit: 10, jobId: j1.id })).rejects.toMatchObject({ statusCode: 403 });
  const [noJobs] = await db.insert(users).values({ email: 'n@x.test', passwordHash: 'x', accountType: 'EMPLOYER', firstName: 'N', lastName: 'J' }).returning();
  expect(await dashboardService.getEmployerApplicants(noJobs!.id, { page: 1, limit: 10 })).toEqual({
    applicants: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
  });
});

it('ranks searchable active candidates for a job', async () => {
  const { employer, other, c1, c2, j1 } = await seed();
  await db.insert(candidateProfiles).values([
    { userId: c1.id, skills: ['sql', 'Excel'], jobTitleOrDesiredRole: 'Data Analyst' },
    { userId: c2.id, skills: ['sql'], searchable: false },
  ]);
  const res = await dashboardService.getEmployerCandidateMatches(employer.id, j1.id);
  expect(res.job).not.toHaveProperty('tags');
  expect(res.totalMatches).toBe(1);
  expect(res.matches[0]).toMatchObject({ candidate: { id: c1.id, name: 'Ann Lee' }, matchedSkills: ['sql', 'excel'] });
  await expect(dashboardService.getEmployerCandidateMatches(other.id, j1.id)).rejects.toMatchObject({ statusCode: 403 });
  await expect(dashboardService.getEmployerCandidateMatches(employer.id, 'bad')).rejects.toMatchObject({ statusCode: 400 });
});
