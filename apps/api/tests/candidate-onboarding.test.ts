// Indeed-style candidate onboarding: PUT /api/v1/onboarding/candidate and POST /candidate/complete.
// Author: Ryan Naidji
import request from 'supertest';
import { eq } from 'drizzle-orm';
import app from '../src/app';
import { db } from '../src/db/client';
import { candidateProfiles, users } from '../src/db/schema';
import { deriveLocation } from '../src/modules/candidates/candidate.service';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';
import { signTestToken } from './helpers/token';

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function makeCandidate(extra: Partial<typeof users.$inferInsert> = {}) {
  const [u] = await db
    .insert(users)
    .values({ email: 'cand@example.test', passwordHash: 'x', accountType: 'TALENT', firstName: 'Ann', lastName: 'Lee', status: 'ACTIVE', isVerified: true, ...extra })
    .returning();
  const token = signTestToken({ userId: u!.id, email: u!.email, accountType: 'TALENT' });
  return { user: u!, auth: `Bearer ${token}` };
}

const profileOf = async (userId: string) =>
  (await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)))[0];
const userOf = async (userId: string) => (await db.select().from(users).where(eq(users.id, userId)))[0]!;

describe('deriveLocation', () => {
  it('formats US and international locations', () => {
    expect(deriveLocation({ city: 'Austin', state: 'TX', country: 'US' })).toBe('Austin, TX');
    expect(deriveLocation({ city: 'Lyon', state: null, country: 'FR' })).toBe('Lyon, France');
    expect(deriveLocation({ city: null })).toBeNull();
    expect(deriveLocation({ state: 'TX' })).toBeUndefined();
  });
});

describe('Candidate onboarding wizard API', () => {
  it('saves a step, derives the location and moves the resume point forward', async () => {
    const { user, auth } = await makeCandidate();

    const res = await request(app)
      .put('/api/v1/onboarding/candidate')
      .set('Authorization', auth)
      .send({ step: 2, phoneNumber: '+15125550100', country: 'us', city: 'Austin', state: 'TX', postalCode: '78701', willingToRelocate: true });

    expect(res.status).toBe(200);
    expect(res.body.onboardingStep).toBe(3);
    const profile = await profileOf(user.id);
    expect(profile).toMatchObject({ country: 'US', city: 'Austin', location: 'Austin, TX', willingToRelocate: true });
    expect((await userOf(user.id)).onboardingStep).toBe(3);
  });

  it('stores job preferences and never moves the resume point backwards', async () => {
    const { user, auth } = await makeCandidate({ onboardingStep: 4 });

    const res = await request(app)
      .put('/api/v1/onboarding/candidate')
      .set('Authorization', auth)
      .send({
        step: 3,
        jobTitleOrDesiredRole: 'Cloud Engineer',
        desiredJobTypes: ['FULL_TIME', 'CONTRACT'],
        desiredWorkSettings: ['REMOTE'],
        desiredPayMin: 95000,
        desiredPayPeriod: 'YEAR',
        availability: 'WITHIN_2_WEEKS',
        workAuthorized: true,
        requiresSponsorship: false,
        securityClearance: 'SECRET',
      });

    expect(res.status).toBe(200);
    expect(res.body.onboardingStep).toBe(4);
    expect(await profileOf(user.id)).toMatchObject({
      desiredJobTypes: ['FULL_TIME', 'CONTRACT'], desiredPayMin: 95000, securityClearance: 'SECRET', requiresSponsorship: false,
    });
  });

  it('clears a field with an empty string and rejects unknown values', async () => {
    const { user, auth } = await makeCandidate();
    await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ step: 4, recentEmployer: 'Acme', educationLevel: 'MASTER' });
    await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ step: 4, recentEmployer: '', educationLevel: '' });
    expect(await profileOf(user.id)).toMatchObject({ recentEmployer: null, educationLevel: null });

    const bad = await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ step: 3, desiredWorkSettings: ['MARS'] });
    expect(bad.status).toBe(400);
    const noStep = await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ city: 'Austin' });
    expect(noStep.status).toBe(400);
  });

  it('refuses to finish without a city and a desired job title', async () => {
    const { user, auth } = await makeCandidate();
    const res = await request(app).post('/api/v1/onboarding/candidate/complete').set('Authorization', auth);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/city and desired job title/);
    expect((await userOf(user.id)).onboardingCompleted).toBe(false);
  });

  it('finishes the onboarding', async () => {
    const { user, auth } = await makeCandidate();
    await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ step: 3, city: 'Austin', state: 'TX', jobTitleOrDesiredRole: 'Analyst' });

    const res = await request(app).post('/api/v1/onboarding/candidate/complete').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(await userOf(user.id)).toMatchObject({ onboardingCompleted: true, onboardingStep: 5 });
  });

  it('requires a verified candidate account', async () => {
    const { auth } = await makeCandidate({ isVerified: false });
    const res = await request(app).put('/api/v1/onboarding/candidate').set('Authorization', auth).send({ step: 2, city: 'Austin' });
    expect(res.status).toBe(403);

    const employer = signTestToken({ userId: '00000000-0000-0000-0000-000000000000', email: 'e@x.test', accountType: 'EMPLOYER' });
    const asEmployer = await request(app).put('/api/v1/onboarding/candidate').set('Authorization', `Bearer ${employer}`).send({ step: 2 });
    expect(asEmployer.status).toBe(403);
  });
});

// Profile page tabs (docs/simplified-candidate-pages.md): PUT /api/v1/candidates/me
describe('Candidate profile page API', () => {
  const put = (auth: string, body: object) => request(app).put('/api/v1/candidates/me').set('Authorization', auth).send(body);

  it('renames the account and saves the headline', async () => {
    const { user, auth } = await makeCandidate();
    const res = await put(auth, { firstName: ' Anna ', lastName: 'Lopez', headline: 'Grants analyst', city: 'Miami', state: 'FL' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ firstName: 'Anna', lastName: 'Lopez' });
    expect(await userOf(user.id)).toMatchObject({ firstName: 'Anna', lastName: 'Lopez' });
    expect(await profileOf(user.id)).toMatchObject({ headline: 'Grants analyst', location: 'Miami, FL' });
    expect((await put(auth, { firstName: '' })).status).toBe(400);
    await put(auth, { portfolioUrl: 'https://anna.dev', linkedinUrl: 'https://linkedin.com/in/anna' });
    expect(await profileOf(user.id)).toMatchObject({ portfolioUrl: 'https://anna.dev', linkedinUrl: 'https://linkedin.com/in/anna' });
    await put(auth, { portfolioUrl: '' });
    expect((await profileOf(user.id))!.portfolioUrl).toBeNull();
    expect((await put(auth, { portfolioUrl: 'not a url' })).status).toBe(400);
  });

  it('saves several job titles, schedules and work areas, and mirrors the first title', async () => {
    const { user, auth } = await makeCandidate();
    const res = await put(auth, {
      desiredJobTitles: ['AI Developer', 'Data Analyst'], workSchedules: ['MONDAY_TO_FRIDAY', 'DAY_SHIFT'], workAreas: ['TECHNOLOGY'],
      desiredPayMin: 5000, desiredPayPeriod: 'MONTH', availability: 'IMMEDIATELY', willingToRelocate: true,
    });
    expect(res.status).toBe(200);
    expect(await profileOf(user.id)).toMatchObject({
      desiredJobTitles: ['AI Developer', 'Data Analyst'], jobTitleOrDesiredRole: 'AI Developer',
      workSchedules: ['MONDAY_TO_FRIDAY', 'DAY_SHIFT'], workAreas: ['TECHNOLOGY'], willingToRelocate: true,
    });
    expect((await put(auth, { workSchedules: ['SOMETIMES'] })).status).toBe(400);
    expect((await put(auth, { workAreas: ['SPACE'] })).status).toBe(400);
    await put(auth, { desiredJobTitles: [] });
    expect((await profileOf(user.id))!.jobTitleOrDesiredRole).toBeNull();
  });

  it('saves the work history and mirrors the current job', async () => {
    const { user, auth } = await makeCandidate();
    const res = await put(auth, {
      experiences: [
        { title: 'Analyst', employer: 'Acme', startDate: '2019-01', endDate: '2021-06' },
        { title: 'Senior Analyst', employer: 'TriMerge', startDate: '2021-07', current: true, description: 'Grants' },
      ],
    });
    expect(res.status).toBe(200);
    const p = await profileOf(user.id);
    expect(p!.experiences).toHaveLength(2);
    expect(p).toMatchObject({ recentJobTitle: 'Senior Analyst', recentEmployer: 'TriMerge' });
    expect((await put(auth, { experiences: [{ title: '' }] })).status).toBe(400);
    expect((await put(auth, { experiences: [{ title: 'X', startDate: '2022-05', endDate: '2021-01' }] })).status).toBe(400);
    expect((await put(auth, { experiences: [{ title: 'X', startDate: 'May 2022' }] })).status).toBe(400);
  });
});

// Profile photo and "Show my number to recruiters" (Profile > About you)
describe('Candidate profile photo and phone visibility', () => {
  // Smallest valid PNG header: the storage checks the real type from these bytes
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

  it('uploads, serves only to allowed users, replaces and removes the photo', async () => {
    const { user, auth } = await makeCandidate();
    const up = await request(app).post('/api/v1/candidates/me/photo').set('Authorization', auth).attach('photo', png, { filename: 'me.png', contentType: 'image/png' });
    expect(up.status).toBe(200);
    expect(up.body.avatarUrl).toMatch(/\/api\/v1\/files\/profile-photos\/[a-f0-9]{32}\.png$/);
    expect((await userOf(user.id)).avatarUrl).toBe(up.body.avatarUrl);

    const path = new URL(up.body.avatarUrl).pathname;
    expect((await request(app).get(path).set('Authorization', auth)).status).toBe(200);
    const [other] = await db.insert(users).values({ email: 'other@example.test', passwordHash: 'x', accountType: 'TALENT', firstName: 'O', lastName: 'T', status: 'ACTIVE', isVerified: true }).returning();
    const otherAuth = `Bearer ${signTestToken({ userId: other!.id, email: other!.email, accountType: 'TALENT' })}`;
    expect((await request(app).get(path).set('Authorization', otherAuth)).status).toBe(403);

    // A text file renamed .png is refused
    const fake = await request(app).post('/api/v1/candidates/me/photo').set('Authorization', auth).attach('photo', Buffer.from('hello'), { filename: 'x.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);

    const removed = await request(app).delete('/api/v1/candidates/me/photo').set('Authorization', auth);
    expect(removed.status).toBe(200);
    expect((await userOf(user.id)).avatarUrl).toBeNull();
    expect((await request(app).get(path).set('Authorization', auth)).status).toBe(403);
  });

  it('saves "show my number" and hides the phone from the recruiter profile view', async () => {
    const { user, auth } = await makeCandidate();
    await request(app).put('/api/v1/candidates/me').set('Authorization', auth).send({ phoneNumber: '+1 305 555 0100', phoneVisible: false });
    const p = await profileOf(user.id);
    expect(p).toMatchObject({ phoneNumber: '+1 305 555 0100', phoneVisible: false });
    const admin = `Bearer ${signTestToken({ userId: '00000000-0000-0000-0000-000000000001', email: 'a@x.test', accountType: 'ADMIN' })}`;
    const view = await request(app).get(`/api/v1/candidates/${p!.id}`).set('Authorization', admin);
    expect(view.status).toBe(200);
    expect(view.body.candidateProfile.phoneNumber).toBeNull();
  });
});
