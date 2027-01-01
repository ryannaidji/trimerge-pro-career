import request from 'supertest';
import app from '../src/app';
import { signTestToken } from './helpers/token';
import { acceptInvitationSchema, createInvitationSchema } from '../src/modules/invitations/invitation.schemas';

describe('Onboarding RBAC routes', () => {
  it('returns 403 for POST /api/v1/onboarding/candidate/step-2 with EMPLOYER token', async () => {
    const token = signTestToken({
      userId: 'employer-id',
      email: 'employer@test.com',
      accountType: 'EMPLOYER',
    });

    const response = await request(app)
      .post('/api/v1/onboarding/candidate/step-2')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('message', 'Forbidden');
  });
});

// Employer accounts are TriMerge recruiters created by invitation only
describe('Employer accounts by invitation', () => {
  const password = 'Str0ng-Passw0rd!';

  it('refuses public employer sign-up on /onboarding/register', async () => {
    const response = await request(app).post('/api/v1/onboarding/register').send({
      fullName: 'Pat Recruiter', email: 'pat@example.test', password, confirmPassword: password,
      role: 'Recruiter', agreeToTerms: true,
    });
    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/invitation/);
  });

  it('refuses public employer sign-up on /auth/register', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      email: 'pat@example.test', password, accountType: 'EMPLOYER', firstName: 'Pat', lastName: 'Recruiter',
    });
    expect(response.status).toBe(403);
  });

  it('the recruiter company steps no longer exist', async () => {
    const token = signTestToken({ userId: 'employer-id', email: 'employer@test.com', accountType: 'EMPLOYER' });
    const response = await request(app).post('/api/v1/onboarding/recruiter/step-2').set('Authorization', `Bearer ${token}`).send({});
    expect(response.status).toBe(404);
  });

  it('only admins can create or list invitations', async () => {
    const employer = signTestToken({ userId: 'employer-id', email: 'employer@test.com', accountType: 'EMPLOYER' });
    expect((await request(app).post('/api/v1/invitations').send({ email: 'new@example.test' })).status).toBe(401);
    expect((await request(app).post('/api/v1/invitations').set('Authorization', `Bearer ${employer}`).send({ email: 'new@example.test' })).status).toBe(403);
    expect((await request(app).get('/api/v1/invitations').set('Authorization', `Bearer ${employer}`)).status).toBe(403);
  });

  it('validates invitation input', () => {
    expect(createInvitationSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(createInvitationSchema.parse({ email: ' Pat@Example.TEST ' }).email).toBe('pat@example.test');
    const base = { token: 'x'.repeat(43), fullName: 'Pat Recruiter', password, confirmPassword: password, agreeToTerms: true };
    expect(acceptInvitationSchema.safeParse(base).success).toBe(true);
    expect(acceptInvitationSchema.safeParse({ ...base, confirmPassword: 'Other-Passw0rd!' }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ ...base, password: 'short', confirmPassword: 'short' }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ ...base, agreeToTerms: false }).success).toBe(false);
  });
});
