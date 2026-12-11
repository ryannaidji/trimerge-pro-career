// The PostgreSQL schema migrates on a fresh database and enforces its main rules.
// Author: Ryan Naidji
import { eq } from 'drizzle-orm';
import { db } from '../src/db/client';
import { jobs, users, applications } from '../src/db/schema';
import { toUser } from '../src/db/mappers';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function makeUser(email = 'a@example.test', accountType: 'TALENT' | 'EMPLOYER' = 'TALENT') {
  const [u] = await db.insert(users).values({ email, passwordHash: 'x', accountType, firstName: 'Ann', lastName: 'Lee' }).returning();
  return u!;
}

it('creates a user with defaults and a nested profile in the API shape', async () => {
  const u = await makeUser();
  expect(u.status).toBe('PENDING_VERIFICATION');
  expect(toUser(u)).toMatchObject({ _id: u.id, profile: { firstName: 'Ann', lastName: 'Lee' } });
});

it('rejects a second account with the same email, whatever the case', async () => {
  await makeUser('same@example.test');
  await expect(makeUser('SAME@example.test')).rejects.toThrow();
});

it('rejects an unknown status and enforces one application per candidate and job', async () => {
  const employer = await makeUser('e@example.test', 'EMPLOYER');
  const candidate = await makeUser('c@example.test');
  const [job] = await db.insert(jobs).values({ employerId: employer.id, title: 'Analyst', description: 'd', employmentType: 'FULL_TIME', department: 'FINANCE' }).returning();
  expect(job!.applicationSettings).toMatchObject({ method: 'PLATFORM', resume: 'OPTIONAL' });
  await db.insert(applications).values({ jobId: job!.id, candidateId: candidate.id });
  await expect(db.insert(applications).values({ jobId: job!.id, candidateId: candidate.id })).rejects.toThrow();
  await expect(db.update(jobs).set({ status: 'ARCHIVED' as 'OPEN' }).where(eq(jobs.id, job!.id))).rejects.toThrow();
});
