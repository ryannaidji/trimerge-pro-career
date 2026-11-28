// AI ranking of a job's applicants (Gerri request #2: "top 5-10 resumes with AI").
// - getJobRanking: scored applicants of one job, best first, plus progress counts.
// - startJobRanking: queue the job's applicants that have no current score (new, failed, skipped,
//   or scored before the job or the resume changed). The recruiter starts it with a button.
// The queue runs in the API process, ONE evaluation at a time with a pause between calls
// (LLM_MIN_INTERVAL_MS) so free tiers such as Groq stay under their rate limits.
// Nothing is called unless AI matching is enabled (AI_MATCHING_ENABLED=true) and configured.
// Author: Ryan Naidji
import { Types } from 'mongoose';
import { AppError } from '../../utils/app-error';
import { JobModel } from '../jobs/job.model';
import { CandidateProfileModel } from '../candidates/candidate.model';
import { ApplicationModel } from '../applications/application.model';
import { AiMatchEvaluationModel } from './ai-match.model';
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
  if (!Types.ObjectId.isValid(jobId)) throw new AppError('Job not found', 404);
  const job = await JobModel.findOne({ _id: jobId, employerId });
  if (!job) throw new AppError('Job not found', 404);
  return job;
}

type AppLite = {
  _id: Types.ObjectId;
  candidateId: any;
  status: string;
  createdAt: Date;
  aiMatchStatus?: string;
  aiError?: string;
};

/** Applications of the job, their profiles and evaluations, and whether each score is current. */
async function loadJobState(job: any) {
  const apps = (await ApplicationModel.find({ jobId: job._id })
    .select('candidateId status createdAt aiMatchStatus aiError')
    .populate('candidateId', 'email profile.firstName profile.lastName')
    .lean()) as unknown as AppLite[];

  const userIds = apps.map((a) => a.candidateId?._id).filter(Boolean);
  const [profiles, evaluations] = await Promise.all([
    CandidateProfileModel.find({ userId: { $in: userIds } })
      .select('userId headline jobTitleOrDesiredRole location yearsOfExperience resumeText')
      .lean(),
    AiMatchEvaluationModel.find({ applicationId: { $in: apps.map((a) => a._id) } })
      .select('-rawResponse -jobSnapshot')
      .lean(),
  ]);
  const profileByUser = new Map(profiles.map((p: any) => [String(p.userId), p]));
  const evaluationByApp = new Map(evaluations.map((e: any) => [String(e.applicationId), e]));
  const jobHash = createHash(buildJobSnapshot(job));

  return apps.map((a) => {
    const user = a.candidateId && typeof a.candidateId === 'object' ? a.candidateId : null;
    const profile: any = user ? profileByUser.get(String(user._id)) : null;
    const evaluation: any = evaluationByApp.get(String(a._id)) ?? null;
    const isCurrent = Boolean(
      evaluation &&
        evaluation.jobContentHash === jobHash &&
        evaluation.resumeTextHash === createHash(profile?.resumeText)
    );
    return { app: a, user, profile, evaluation, isCurrent };
  });
}

type JobState = Awaited<ReturnType<typeof loadJobState>>[number];

const needsScoring = (s: JobState) =>
  !isQueued(String(s.app._id)) && (s.app.aiMatchStatus !== 'COMPLETED' || !s.evaluation || !s.isCurrent);

export const aiRankingService = {
  async getJobRanking(employerId: string, jobId: string, limit = 10) {
    const job = await ownJob(employerId, jobId);
    const state = await loadJobState(job);

    const counts = { total: state.length, scored: 0, outdated: 0, queued: 0, failed: 0, skipped: 0, notScored: 0 };
    for (const s of state) {
      if (isQueued(String(s.app._id))) counts.queued++;
      else if (s.app.aiMatchStatus === 'COMPLETED' && s.evaluation) s.isCurrent ? counts.scored++ : counts.outdated++;
      else if (s.app.aiMatchStatus === 'FAILED') counts.failed++;
      else if (s.app.aiMatchStatus === 'SKIPPED') counts.skipped++;
      else counts.notScored++;
    }

    const ranked = state
      .filter((s) => s.evaluation)
      .sort((a, b) => b.evaluation.overallScore - a.evaluation.overallScore || b.evaluation.confidenceScore - a.evaluation.confidenceScore)
      .slice(0, limit)
      .map((s, index) => ({
        rank: index + 1,
        applicationId: String(s.app._id),
        status: s.app.status,
        appliedAt: s.app.createdAt,
        candidate: {
          name: [s.user?.profile?.firstName, s.user?.profile?.lastName].filter(Boolean).join(' ') || s.user?.email || 'Candidate',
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
      .filter((s) => !isQueued(String(s.app._id)) && (s.app.aiMatchStatus === 'FAILED' || s.app.aiMatchStatus === 'SKIPPED'))
      .slice(0, 20)
      .map((s) => ({
        applicationId: String(s.app._id),
        name: [s.user?.profile?.firstName, s.user?.profile?.lastName].filter(Boolean).join(' ') || 'Candidate',
        status: s.app.aiMatchStatus,
        reason: s.app.aiError || '',
      }));

    return {
      job: { id: String(job._id), title: job.title },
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
    const ids = state.filter(needsScoring).map((s) => String(s.app._id));
    if (ids.length) {
      await ApplicationModel.updateMany(
        { _id: { $in: ids } },
        { $set: { aiMatchStatus: 'PENDING' }, $unset: { aiError: '' } }
      );
    }
    const queuedCount = enqueueAiEvaluations(ids);
    return { queued: queuedCount, message: queuedCount ? `${queuedCount} applicant(s) queued for AI scoring.` : 'Every applicant already has a current AI score.' };
  },
};
