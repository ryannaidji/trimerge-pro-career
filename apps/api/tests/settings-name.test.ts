// Settings > Your name: PATCH /api/v1/settings/name (recruiters, admins and candidates).
// Author: Ryan Naidji
import request from 'supertest';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/db/client';
import { users } from '../src/db/schema';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';
import { signTestToken } from './helpers/token';

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function makeUser(accountType: 'EMPLOYER' | 'TALENT' | 'ADMIN') {
  const [u] = await db
    .insert(users)
    .values({ email: `${accountType.toLowerCase()}@example.test`, passwordHash: 'x', accountType, firstName: 'Old', lastName: 'Name', status: 'ACTIVE', isVerified: true })
    .returning();
  return { user: u!, auth: `Bearer ${signTestToken({ userId: u!.id, email: u!.email, accountType })}` };
}

describe('PATCH /api/v1/settings/name', () => {
  it.each(['EMPLOYER', 'ADMIN', 'TALENT'] as const)('saves the first and last name (%s)', async (type) => {
    const { user, auth } = await makeUser(type);
    const res = await request(app).patch('/api/v1/settings/name').set('Authorization', auth).send({ firstName: '  Dana ', lastName: 'Recruiter' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ firstName: 'Dana', lastName: 'Recruiter' });
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row).toMatchObject({ firstName: 'Dana', lastName: 'Recruiter' });
  });

  it('refuses empty or too long names, and visitors', async () => {
    const { auth } = await makeUser('EMPLOYER');
    expect((await request(app).patch('/api/v1/settings/name').set('Authorization', auth).send({ firstName: ' ', lastName: 'X' })).status).toBe(400);
    expect((await request(app).patch('/api/v1/settings/name').set('Authorization', auth).send({ firstName: 'A'.repeat(81), lastName: 'X' })).status).toBe(400);
    expect((await request(app).patch('/api/v1/settings/name').set('Authorization', auth).send({ firstName: 'A' })).status).toBe(400);
    expect((await request(app).patch('/api/v1/settings/name').send({ firstName: 'A', lastName: 'B' })).status).toBe(401);
  });
});
