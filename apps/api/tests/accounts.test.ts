// Account services on PostgreSQL (in-memory PGlite): OTP checks, refresh-token revocation, invitations,
// talent search filters and account deletion.
// Author: Ryan Naidji
import { eq } from 'drizzle-orm';
import { db } from '../src/db/client';
import {
  applications,
  bookmarks,
  candidateProfiles,
  employerInvitations,
  jobs,
  otpCodes,
  refreshTokens,
  users,
} from '../src/db/schema';
import { authService } from '../src/modules/auth/auth.service';
import { invitationService } from '../src/modules/invitations/invitation.service';
import { adminService } from '../src/modules/admin/admin.service';
import { candidateService } from '../src/modules/candidates/candidate.service';
import { searchCandidates, candidateSearchQuerySchema } from '../src/modules/candidates/candidate-search.service';
import { onboardingService } from '../src/modules/onboarding/onboarding.service';
import { resetTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/db';

jest.mock('../src/lib/mailgun', () => ({
  sendVerificationOtpEmail: jest.fn(),
  sendResetPasswordEmail: jest.fn(),
  sendEmployerInvitationEmail: jest.fn(),
}));
jest.mock('../src/utils/generate-otp', () => ({ generateOtp: () => '123456' }));

beforeAll(startTestDatabase);
afterEach(resetTestDatabase);
afterAll(stopTestDatabase);

async function makeUser(email: string, accountType: 'TALENT' | 'EMPLOYER' | 'ADMIN' = 'TALENT', extra: Partial<typeof users.$inferInsert> = {}) {
  const [u] = await db
    .insert(users)
    .values({ email, passwordHash: 'x', accountType, firstName: 'Ann', lastName: 'Lee', status: 'ACTIVE', isVerified: true, ...extra })
    .returning();
  return u!;
}

async function makeJob(employerId: string) {
  const [job] = await db
    .insert(jobs)
    .values({ employerId, title: 'Analyst', description: 'd', employmentType: 'FULL_TIME', department: 'FINANCE', tags: ['secret'] })
    .returning();
  return job!;
}

describe('auth', () => {
  const password = 'correct-horse-battery';

  it('counts wrong OTP attempts, verifies the email and signs in', async () => {
    await authService.register({ email: 'new@example.test', password, accountType: 'TALENT', firstName: 'Ann', lastName: 'Lee' });
    await expect(authService.register({ email: 'new@example.test', password, accountType: 'TALENT', firstName: 'A', lastName: 'B' }))
      .rejects.toMatchObject({ statusCode: 409 });

    await expect(authService.verifyOtp({ email: 'new@example.test', otp: '000000', type: 'VERIFY_EMAIL' }))
      .rejects.toMatchObject({ statusCode: 400 });
    const [otp] = await db.select().from(otpCodes);
    expect(otp!.attemptCount).toBe(1);

    const verified = await authService.verifyOtp({ email: 'new@example.test', otp: '123456', type: 'VERIFY_EMAIL' });
    expect(verified.user).toMatchObject({ email: 'new@example.test', isVerified: true, status: 'ACTIVE', profile: { firstName: 'Ann', lastName: 'Lee' } });
    expect(verified.refreshToken).toBeTruthy();

    // The code is single-use
    await expect(authService.verifyOtp({ email: 'new@example.test', otp: '123456', type: 'VERIFY_EMAIL' }))
      .rejects.toMatchObject({ statusCode: 400 });

    const login = await authService.login({ email: 'NEW@example.test', password });
    expect(login.user).toMatchObject({ onboardingStep: 1, onboardingCompleted: false });
    const refreshed = await authService.refreshToken({ refreshToken: login.refreshToken! });
    expect(refreshed.accessToken).toBeTruthy();
  });

  it('revokes refresh tokens on password reset', async () => {
    await authService.register({ email: 'r@example.test', password, accountType: 'TALENT', firstName: 'Ann', lastName: 'Lee' });
    await authService.verifyOtp({ email: 'r@example.test', otp: '123456', type: 'VERIFY_EMAIL' });
    const { refreshToken } = await authService.login({ email: 'r@example.test', password });

    await authService.forgotPassword({ email: 'r@example.test' });
    await authService.resetPassword({ email: 'r@example.test', otp: '123456', newPassword: 'another-long-password' });

    const tokens = await db.select().from(refreshTokens);
    expect(tokens.every((t) => t.revokedAt !== null)).toBe(true);
    await expect(authService.refreshToken({ refreshToken: refreshToken! })).rejects.toMatchObject({ statusCode: 401 });
    await expect(authService.login({ email: 'r@example.test', password })).rejects.toMatchObject({ statusCode: 401 });
  });

  it('returns 404 for an unknown or malformed user id', async () => {
    await expect(authService.me('not-a-uuid')).rejects.toMatchObject({ statusCode: 404 });
    await expect(onboardingService.getStatus('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('invitations', () => {
  it('replaces a pending invitation, accepts once and creates an active employer', async () => {
    const admin = await makeUser('admin@example.test', 'ADMIN');
    const first = await invitationService.create(admin.id, { email: 'Rec@Example.test' });
    const second = await invitationService.create(admin.id, { email: 'rec@example.test', firstName: 'Rae' });

    const list = await invitationService.list();
    expect(list.invitations.find((i) => i.id === first.invitation.id)?.status).toBe('REVOKED');
    expect(second.invitation).toMatchObject({ email: 'rec@example.test', status: 'PENDING', firstName: 'Rae' });

    const oldToken = new URL(first.inviteUrl).searchParams.get('token')!;
    await expect(invitationService.lookup(oldToken)).rejects.toMatchObject({ statusCode: 404 });

    const token = new URL(second.inviteUrl).searchParams.get('token')!;
    const accepted = await invitationService.accept({
      token, fullName: 'Rae Smith', password: 'long-enough-pass', confirmPassword: 'long-enough-pass', agreeToTerms: true,
    });
    expect(accepted.user).toMatchObject({ accountType: 'EMPLOYER', status: 'ACTIVE', isVerified: true, profile: { firstName: 'Rae', lastName: 'Smith' } });
    await expect(invitationService.lookup(token)).rejects.toMatchObject({ statusCode: 410 });
    await expect(invitationService.revoke(second.invitation.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(invitationService.revoke('bad-id')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses an expired invitation', async () => {
    const admin = await makeUser('admin@example.test', 'ADMIN');
    const { inviteUrl, invitation } = await invitationService.create(admin.id, { email: 'late@example.test' });
    await db.update(employerInvitations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(employerInvitations.id, invitation.id));
    const token = new URL(inviteUrl).searchParams.get('token')!;
    await expect(invitationService.lookup(token)).rejects.toMatchObject({ statusCode: 410 });
  });
});

describe('talent search', () => {
  it('returns only searchable, active candidates matching skills and location', async () => {
    const a = await makeUser('a@example.test');
    const b = await makeUser('b@example.test');
    const hidden = await makeUser('h@example.test');
    const suspended = await makeUser('s@example.test', 'TALENT', { status: 'SUSPENDED' });
    await db.insert(candidateProfiles).values([
      { userId: a.id, skills: ['Python', 'SQL'], location: 'Montréal', jobTitleOrDesiredRole: 'Data analyst' },
      { userId: b.id, skills: ['Java'], location: 'Toronto' },
      { userId: hidden.id, skills: ['Python'], location: 'Montreal', searchable: false },
      { userId: suspended.id, skills: ['Python'], location: 'Montreal' },
    ]);

    const bySkill = await searchCandidates(candidateSearchQuerySchema.parse({ skills: 'python' }));
    expect(bySkill.candidates).toHaveLength(1);
    expect(bySkill.candidates[0]).toMatchObject({ candidateId: a.id, name: 'Ann Lee', matchedSkills: ['python'] });

    const byLocation = await searchCandidates(candidateSearchQuerySchema.parse({ location: 'montreal' }));
    expect(byLocation.pagination.total).toBe(1);

    const all = await searchCandidates(candidateSearchQuerySchema.parse({}));
    expect(all.pagination.total).toBe(2);
  });
});

describe('profiles and admin', () => {
  it('returns the candidate profile with a summary and private fields removed', async () => {
    const employer = await makeUser('e@example.test', 'EMPLOYER');
    const candidate = await makeUser('c@example.test');
    const job = await makeJob(employer.id);
    const { profile } = await candidateService.updateMe(candidate.id, { headline: 'Dev' });
    await db.insert(applications).values({ jobId: job.id, candidateId: candidate.id, interest: 'YES' });

    const result = await candidateService.getById(profile.id);
    expect(result.candidateProfile).toMatchObject({ _id: profile.id, headline: 'Dev', searchable: true });
    expect(result.applicationSummary).toMatchObject({ totalApplications: 1, pendingApplications: 1 });
    expect(result.recentApplications[0]!.jobId).toMatchObject({ _id: job.id, title: 'Analyst' });
    expect(result.recentApplications[0]).not.toHaveProperty('interest');
    await expect(candidateService.getById('nope')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('lists users without password hashes and hides job tags', async () => {
    const employer = await makeUser('boss@example.test', 'EMPLOYER', { companyName: 'TriMerge' });
    await makeUser('x@example.test');
    await makeJob(employer.id);

    const found = await adminService.listUsers({ page: 1, limit: 10, search: 'trimerge' });
    expect(found.pagination.total).toBe(1);
    expect(found.users[0]).toMatchObject({ _id: employer.id, profile: { companyName: 'TriMerge' } });
    expect(found.users[0]).not.toHaveProperty('passwordHash');

    const jobList = await adminService.listJobs({ page: 1, limit: 10 });
    expect(jobList.jobs[0]).not.toHaveProperty('tags');
  });

  it('deletes a candidate with their applications, bookmarks and tokens', async () => {
    const employer = await makeUser('e@example.test', 'EMPLOYER');
    const candidate = await makeUser('c@example.test');
    const job = await makeJob(employer.id);
    await db.insert(candidateProfiles).values({ userId: candidate.id });
    await db.insert(applications).values({ jobId: job.id, candidateId: candidate.id });
    await db.insert(bookmarks).values({ jobId: job.id, candidateId: candidate.id });
    await db.insert(refreshTokens).values({ userId: candidate.id, tokenHash: 'h', expiresAt: new Date() });

    await adminService.deleteUser(candidate.id);

    expect(await db.$count(users, eq(users.id, candidate.id))).toBe(0);
    expect(await db.$count(applications)).toBe(0);
    expect(await db.$count(bookmarks)).toBe(0);
    expect(await db.$count(candidateProfiles)).toBe(0);
    expect(await db.$count(refreshTokens)).toBe(0);
  });

  it('deletes an employer with their jobs and the applications to them; never an admin', async () => {
    const employer = await makeUser('e@example.test', 'EMPLOYER');
    const candidate = await makeUser('c@example.test');
    const job = await makeJob(employer.id);
    await db.insert(applications).values({ jobId: job.id, candidateId: candidate.id });

    await adminService.deleteUser(employer.id);
    expect(await db.$count(jobs)).toBe(0);
    expect(await db.$count(applications)).toBe(0);
    expect(await db.$count(users, eq(users.id, candidate.id))).toBe(1);

    const admin = await makeUser('admin@example.test', 'ADMIN');
    await expect(adminService.deleteUser(admin.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(adminService.deleteUser('bad')).rejects.toMatchObject({ statusCode: 404 });
  });
});
