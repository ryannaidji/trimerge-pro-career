// AI ranking end to end: in-memory MongoDB + a fake LLM (the openai SDK is mocked, so no real API
// is ever called). Checks scoring, ranking order, ownership, the disabled state and the AI sort.
// Author: Ryan Naidji
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Fake LLM: the score is read from a "SCORE=NN" marker in the resume text of the prompt
const fakeLlm = jest.fn(async (body: any) => {
  const prompt: string = body.messages[1].content;
  const score = Number(/SCORE=(\d+)/.exec(prompt)?.[1] ?? 40);
  return {
    choices: [{
      message: {
        content: JSON.stringify({
          overallScore: score,
          confidenceScore: 80,
          confidenceReason: 'Clear resume',
          scoreBreakdown: { skills: score, experience: score, education: 50, seniority: 50, locationFit: 50, resumeQuality: 70, coverLetterAlignment: 0 },
          matchedSkills: ['Python'], missingSkills: [],
          requiredSkillsMatched: ['Python'], requiredSkillsMissing: score < 60 ? ['AWS'] : [],
          preferredSkillsMatched: [], preferredSkillsMissing: [],
          strengths: ['Relevant experience'], concerns: [],
          evidence: [{ criterion: 'Python', matchLevel: 'STRONG', evidence: 'Listed', source: 'RESUME' }],
          recruiterSummary: `Summary for score ${score}`,
          detailedRecruiterAnalysis: 'Analysis',
          candidateMessage: 'Thanks for applying.',
        }),
      },
    }],
  };
});
jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ chat: { completions: { create: fakeLlm } } })),
}));

import app from '../src/app';
import { UserModel } from '../src/modules/users/user.model';
import { JobModel } from '../src/modules/jobs/job.model';
import { CandidateProfileModel } from '../src/modules/candidates/candidate.model';
import { ApplicationModel } from '../src/modules/applications/application.model';
import { EMPLOYMENT_TYPES } from '../src/modules/jobs/job.constants';
import { ALL_DEPARTMENTS } from '../src/modules/jobs/departments';
import { waitForAiQueue } from '../src/modules/ai-matching/ai-ranking.service';
import { signTestToken } from './helpers/token';

let mongo: MongoMemoryServer;
let employerToken: string;
let otherEmployerToken: string;
let jobId: string;

const SAVED_ENV = { ...process.env };

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const user = (email: string, accountType: string, firstName: string) =>
    UserModel.create({ email, accountType, passwordHash: 'x', status: 'ACTIVE', profile: { firstName, lastName: 'Test' } });

  const employer = await user('recruiter@test.com', 'EMPLOYER', 'Rita');
  const other = await user('other@test.com', 'EMPLOYER', 'Otto');
  employerToken = signTestToken({ userId: String(employer._id), email: employer.email, accountType: 'EMPLOYER' });
  otherEmployerToken = signTestToken({ userId: String(other._id), email: other.email, accountType: 'EMPLOYER' });

  const job = await JobModel.create({
    employerId: employer._id, title: 'Python developer', description: 'Build APIs in Python on AWS.',
    employmentType: EMPLOYMENT_TYPES[0], department: ALL_DEPARTMENTS[0], skills: ['Python', 'AWS'],
  });
  jobId = String(job._id);

  // Three applicants with readable resumes (scores 55, 92, 74) and one without a resume
  const people: [string, number | null][] = [['Ann', 55], ['Ben', 92], ['Cleo', 74], ['Dan', null]];
  for (const [name, score] of people) {
    const candidate = await user(`${name.toLowerCase()}@test.com`, 'TALENT', name);
    await CandidateProfileModel.create({
      userId: candidate._id,
      ...(score !== null && {
        resumeText: `Experienced Python developer. Built many APIs and services over five years. SCORE=${score}`,
        resumeParsingStatus: 'SUCCESS',
      }),
    });
    await ApplicationModel.create({ jobId: job._id, candidateId: candidate._id, status: 'PENDING' });
  }
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

afterEach(() => {
  process.env = { ...SAVED_ENV };
});

const enableFakeLlm = () => {
  process.env.AI_MATCHING_ENABLED = 'true';
  process.env.LLM_PROVIDER = 'custom';
  process.env.LLM_BASE_URL = 'http://fake-llm.local/v1';
  process.env.LLM_MODEL = 'fake-model';
  process.env.LLM_MIN_INTERVAL_MS = '0';
};

const getRanking = (token = employerToken, limit = 10) =>
  request(app).get(`/api/v1/applications/employer/ai-ranking?jobId=${jobId}&limit=${limit}`).set('Authorization', `Bearer ${token}`);

describe('AI ranking (integration, fake LLM)', () => {
  it('reports AI as off and refuses to start, without calling the LLM', async () => {
    delete process.env.AI_MATCHING_ENABLED;
    const res = await getRanking();
    expect(res.status).toBe(200);
    expect(res.body.ai.enabled).toBe(false);
    expect(res.body.counts).toMatchObject({ total: 4, scored: 0, notScored: 4 });

    const start = await request(app).post('/api/v1/applications/employer/ai-ranking').set('Authorization', `Bearer ${employerToken}`).send({ jobId });
    expect(start.status).toBe(400);
    expect(fakeLlm).not.toHaveBeenCalled();
  });

  it('hides the job from another employer', async () => {
    expect((await getRanking(otherEmployerToken)).status).toBe(404);
  });

  it('scores applicants one by one and ranks them best first', async () => {
    enableFakeLlm();
    const start = await request(app).post('/api/v1/applications/employer/ai-ranking').set('Authorization', `Bearer ${employerToken}`).send({ jobId });
    expect(start.status).toBe(202);
    expect(start.body.queued).toBe(4);
    await waitForAiQueue();

    // Dan has no resume: skipped without an LLM call
    expect(fakeLlm).toHaveBeenCalledTimes(3);

    const res = await getRanking(employerToken, 2);
    expect(res.body.counts).toMatchObject({ total: 4, scored: 3, skipped: 1, queued: 0 });
    expect(res.body.ranked.map((r: any) => [r.candidate.name, r.ai.score])).toEqual([['Ben Test', 92], ['Cleo Test', 74]]);
    expect(res.body.ranked[0]).toMatchObject({ rank: 1, ai: { recommendation: 'STRONG_MATCH', isCurrent: true, model: 'custom:fake-model' } });
    expect(res.body.problems).toEqual([expect.objectContaining({ name: 'Dan Test', status: 'SKIPPED', reason: 'Candidate resume text is not available' })]);
  });

  it('does not rescore applicants whose score is current', async () => {
    enableFakeLlm();
    fakeLlm.mockClear();
    const start = await request(app).post('/api/v1/applications/employer/ai-ranking').set('Authorization', `Bearer ${employerToken}`).send({ jobId });
    expect(start.body.queued).toBe(1); // only the skipped applicant is retried
    await waitForAiQueue();
    expect(fakeLlm).not.toHaveBeenCalled();
  });

  it('marks scores outdated when the job changes', async () => {
    await JobModel.updateOne({ _id: jobId }, { $set: { description: 'Build APIs in Python and Go on AWS.' } });
    const res = await getRanking();
    expect(res.body.counts).toMatchObject({ scored: 0, outdated: 3 });
    expect(res.body.ranked[0].ai.isCurrent).toBe(false);
  });

  it('sorts Manage candidates by AI score and shows the AI match on the candidate page', async () => {
    const list = await request(app).get(`/api/v1/applications/employer?jobId=${jobId}&sort=ai`).set('Authorization', `Bearer ${employerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.applications.map((a: any) => a.ai?.score ?? null)).toEqual([92, 74, 55, null]);

    const page = await request(app).get(`/api/v1/applications/employer/${list.body.applications[0].id}`).set('Authorization', `Bearer ${employerToken}`);
    expect(page.body.aiMatch).toMatchObject({ score: 92, summary: 'Summary for score 92', requiredSkillsMatched: ['Python'] });
  });
});
