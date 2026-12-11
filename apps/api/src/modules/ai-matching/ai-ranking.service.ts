// AI ranking of a job's applicants (Gerri request #2: "top 5-10 resumes with AI").
// - getJobRanking: scored applicants of one job, best first, plus progress counts.
// - startJobRanking: queue the job's applicants that have no current score (new, failed, skipped,
//   or scored before the job or the resume changed). The recruiter starts it with a button.
// The queue runs in the API process, ONE evaluation at a time with a pause between calls
// (LLM_MIN_INTERVAL_MS) so free tiers such as Groq stay under their rate limits.
// Nothing is called unless AI matching is enabled (AI_MATCHING_ENABLED=true) and configured.
// Author: Ryan Naidji
import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import { aiMatchEvaluations, applications, candidateProfiles, jobs, users, type JobRow } from '../../db/schema';
import { isUuid } from '../../db/mappers';
import { aiMatchService, buildJobSnapshot, createHash, isAiMatchingAvailable } from './ai-match.service';
import { getLlmConfig, llmLabel } from './llm-client';

// ---------------------------------------------------------------------------------------------
// In-process queue
// ---------------------------------------------------------------------------------------------

const queue: string[] = [];
const queued = new Set<string>();
let running = false;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function drain() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift()!;
      try {
        await aiMatchService.evaluateApplication(id);
      } catch (error) {
        // The failure is saved on the application (aiMatchStatus FAILED + aiError)
        console.error(`AI ranking: evaluation of application ${id} failed:`, error instanceof Error ? error.message : error);
      } finally {
        queued.delete(id);
      }
      const pause = getLlmConfig().minIntervalMs;
      if (queue.length && pause > 0) await sleep(pause);
    }
  } finally {
    running = false;
  }
}

/** Add applications to the queue (duplicates are ignored). Does nothing when AI matching is off. */
export function enqueueAiEvaluations(applicationIds: string[]) {
  if (!isAiMatchingAvailable()) return 0;
  let added = 0;
  for (const id of applicationIds) {
    if (queued.has(id)) continue;
    queued.add(id);
    queue.push(id);
    added++;
  }
  void drain();
  return added;
}

export const isQueued = (applicationId: string) => queued.has(applicationId);

/** Test helper: wait until the queue is empty. */
export async function waitForAiQueue() {
  while (running || queue.length) await sleep(20);
}

// ---------------------------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------------------------

async function ownJob(employerId: string, jobId: string) {
  if (!isUuid(jobId)) throw new AppError('Job not found', 404);
  const [job] = await db.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.employerId, employerId))).limit(1);
  if (!job) throw new AppError('Job not found', 404);
  return job;
}

// Evaluation columns without the large raw answer and job snapshot
const { rawResponse: _rawResponse, jobSnapshot: _jobSnapshot, ...evaluationColumns } = getTableColumns(aiMatchEvaluations);

/** Applications of the job, their profiles and evaluations, and whether each score is current. */
async function loadJobState(job: JobRow) {
  const rows = await db
    .select({
      app: {
        id: applications.id,
        candidateId: applications.candidateId,
        status: applications.status,
        createdAt: applications.createdAt,
        aiMatchStatus: applications.aiMatchStatus,
        aiError: applications.aiError,
      },
      user: { id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName },
    })
    .from(applications)
    .leftJoin(users, eq(users.id, applications.candidateId))
    .where(eq(applications.jobId, job.id));

  const userIds = rows.map((r) => r.user?.id).filter((id): id is string => Boolean(id));
  const appIds = rows.map((r) => r.app.id);
  const [profiles, evaluations] = await Promise.all([
    userIds.length
      ? db
          .select({
            userId: candidateProfiles.userId,
            headline: candidateProfiles.headline,
            jobTitleOrDesiredRole: candidateProfiles.jobTitleOrDesiredRole,
            location: candidateProfiles.location,
            yearsOfExperience: candidateProfiles.yearsOfExperience,
            resumeText: candidateProfiles.resumeText,
          })
          .from(candidateProfiles)
          .where(inArray(candidateProfiles.userId, userIds))
      : Promise.resolve([]),
    appIds.length
      ? db.select(evaluationColumns).from(aiMatchEvaluations).where(inArray(aiMatchEvaluations.applicationId, appIds))
      : Promise.resolve([]),
  ]);
  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));
  const evaluationByApp = new Map(evaluations.map((e) => [e.applicationId, e]));
  const jobHash = createHash(buildJobSnapshot(job));

  return rows.map(({ app, user }) => {
    const profile = user ? profileByUser.get(user.id) ?? null : null;
    const evaluation = evaluationByApp.get(app.id) ?? null;
    const isCurrent = Boolean(
      evaluation &&
        evaluation.jobContentHash === jobHash &&
        evaluation.resumeTextHash === createHash(profile?.resumeText)
    );
    return { app, user, profile, evaluation, isCurrent };
  });
}

type JobState = Awaited<ReturnType<typeof loadJobState>>[number];

const needsScoring = (s: JobState) =>
  !isQueued(s.app.id) && (s.app.aiMatchStatus !== 'COMPLETED' || !s.evaluation || !s.isCurrent);

export const aiRankingService = {
  async getJobRanking(employerId: string, jobId: string, limit = 10) {
    const job = await ownJob(employerId, jobId);
    const state = await loadJobState(job);

    const counts = { total: state.length, scored: 0, outdated: 0, queued: 0, failed: 0, skipped: 0, notScored: 0 };
    for (const s of state) {
      if (isQueued(s.app.id)) counts.queued++;
      else if (s.app.aiMatchStatus === 'COMPLETED' && s.evaluation) s.isCurrent ? counts.scored++ : counts.outdated++;
      else if (s.app.aiMatchStatus === 'FAILED') counts.failed++;
      else if (s.app.aiMatchStatus === 'SKIPPED') counts.skipped++;
      else counts.notScored++;
    }

    const ranked = state
      .flatMap((s) => (s.evaluation ? [{ ...s, evaluation: s.evaluation }] : []))
      .sort((a, b) => b.evaluation.overallScore - a.evaluation.overallScore || b.evaluation.confidenceScore - a.evaluation.confidenceScore)
      .slice(0, limit)
      .map((s, index) => ({
        rank: index + 1,
        applicationId: s.app.id,
        status: s.app.status,
        appliedAt: s.app.createdAt,
        candidate: {
          name: [s.user?.firstName, s.user?.lastName].filter(Boolean).join(' ') || s.user?.email || 'Candidate',
          title: s.profile?.jobTitleOrDesiredRole || s.profile?.headline || '',
          location: s.profile?.location || '',
          yearsOfExperience: s.profile?.yearsOfExperience || '',
        },
        ai: {
          score: s.evaluation.overallScore,
          recommendation: s.evaluation.recommendation,
          confidenceLevel: s.evaluation.confidenceLevel,
          summary: s.evaluation.recruiterSummary,
          strengths: s.evaluation.strengths ?? [],
          concerns: s.evaluation.concerns ?? [],
          requiredSkillsMatched: s.evaluation.requiredSkillsMatched ?? [],
          requiredSkillsMissing: s.evaluation.requiredSkillsMissing ?? [],
          isCurrent: s.isCurrent,
          model: s.evaluation.aiModel,
          evaluatedAt: s.evaluation.updatedAt,
        },
      }));

    // Reasons shown for applicants the AI could not score (e.g. no readable resume)
    const problems = state
      .filter((s) => !isQueued(s.app.id) && (s.app.aiMatchStatus === 'FAILED' || s.app.aiMatchStatus === 'SKIPPED'))
      .slice(0, 20)
      .map((s) => ({
        applicationId: s.app.id,
        name: [s.user?.firstName, s.user?.lastName].filter(Boolean).join(' ') || 'Candidate',
        status: s.app.aiMatchStatus,
        reason: s.app.aiError || '',
      }));

    return {
      job: { id: job.id, title: job.title },
      ai: { enabled: isAiMatchingAvailable(), model: llmLabel() },
      running: counts.queued > 0,
      counts,
      ranked,
      problems,
    };
  },

  async startJobRanking(employerId: string, jobId: string) {
    const job = await ownJob(employerId, jobId);
    if (!isAiMatchingAvailable()) {
      throw new AppError('AI ranking is turned off. An administrator must enable it (AI_MATCHING_ENABLED and LLM_PROVIDER).', 400);
    }
    const state = await loadJobState(job);
    const ids = state.filter(needsScoring).map((s) => s.app.id);
    if (ids.length) {
      await db.update(applications).set({ aiMatchStatus: 'PENDING', aiError: null }).where(inArray(applications.id, ids));
    }
    const queuedCount = enqueueAiEvaluations(ids);
    return { queued: queuedCount, message: queuedCount ? `${queuedCount} applicant(s) queued for AI scoring.` : 'Every applicant already has a current AI score.' };
  },
};
