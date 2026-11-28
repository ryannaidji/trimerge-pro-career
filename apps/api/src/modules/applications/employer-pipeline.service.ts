// Employer portal "Candidates" (phase 3, inspired by Indeed "Manage candidates" / "Find candidates").
// - listForEmployer: applications across the employer's jobs (or one job) with stage counts,
//   search, private interest filter, sort and pagination.
// - setInterest: the employer's private ✓ / ? / ✗ mark (no email to the candidate).
// - findCandidates: people who applied to the employer's OTHER jobs and fit this one (rule-based,
//   no AI), excluding candidates hidden from talent search and those who already applied.
// Author: Ryan Naidji
import { Types } from 'mongoose';
import { AppError } from '../../utils/app-error';
import { JobModel } from '../jobs/job.model';
import { CandidateProfileModel } from '../candidates/candidate.model';
import { calculateSkillScore, getTextMatchScore, getTitleMatchScore } from '../dashboard/dashboard.service';
import { ApplicationModel } from './application.model';
import { AiMatchEvaluationModel } from '../ai-matching/ai-match.model';
import { APPLICATION_STATUSES, ApplicationInterest } from './application.constants';
import { EmployerPipelineQuery } from './application.schemas';

// Upper bound of applications loaded for one request (search runs over names, skills and titles)
const MAX_SCAN = 5000;

type JobLite = {
  _id: Types.ObjectId;
  title: string;
  location?: string;
  status: string;
  skills?: string[];
  description?: string;
  requirements?: string;
};

async function employerJobs(employerId: string) {
  return (await JobModel.find({ employerId })
    .select('_id title location status skills description requirements')
    .lean()) as unknown as JobLite[];
}

/** Applications + candidate user + profile, shaped for the portal. */
async function loadItems(filter: Record<string, unknown>, jobsById: Map<string, JobLite>) {
  const apps = await ApplicationModel.find(filter)
    .select('+interest jobId candidateId status interest createdAt updatedAt coverLetter resumeFileUrl coverLetterFileUrl isUsCitizen aiMatchStatus aiOverallScore aiRecommendation')
    .populate('candidateId', 'email status profile.firstName profile.lastName')
    .sort({ createdAt: -1 })
    .limit(MAX_SCAN)
    .lean();

  const userIds = apps.map((a: any) => a.candidateId?._id).filter(Boolean);
  const profiles = await CandidateProfileModel.find({ userId: { $in: userIds } })
    .select('userId headline jobTitleOrDesiredRole location yearsOfExperience skills professionalSummary bio phoneNumber linkedinUrl portfolioUrl resumeUrl searchable')
    .lean();
  const profileByUser = new Map(profiles.map((p: any) => [String(p.userId), p]));

  return apps.map((a: any) => {
    const user = a.candidateId && typeof a.candidateId === 'object' ? a.candidateId : null;
    const p: any = user ? profileByUser.get(String(user._id)) : null;
    const job = jobsById.get(String(a.jobId));
    return {
      id: String(a._id),
      status: a.status as string,
      interest: (a.interest ?? null) as ApplicationInterest | null,
      createdAt: a.createdAt as Date,
      updatedAt: a.updatedAt as Date,
      coverLetter: a.coverLetter as string | undefined,
      resumeFileUrl: (a.resumeFileUrl || p?.resumeUrl) as string | undefined,
      coverLetterFileUrl: a.coverLetterFileUrl as string | undefined,
      isUsCitizen: a.isUsCitizen as boolean | undefined,
      // Advisory AI match score, when the applicant has been scored (Candidates › AI ranking)
      ai: a.aiMatchStatus === 'COMPLETED' && typeof a.aiOverallScore === 'number'
        ? { score: a.aiOverallScore as number, recommendation: a.aiRecommendation as string }
        : null,
      job: job ? { id: String(job._id), title: job.title, location: job.location ?? '' } : null,
      candidate: {
        id: user ? String(user._id) : null,
        name: [user?.profile?.firstName, user?.profile?.lastName].filter(Boolean).join(' ') || user?.email || 'Candidate',
        email: user?.email as string | undefined,
        accountStatus: user?.status as string | undefined,
        title: (p?.jobTitleOrDesiredRole || p?.headline || '') as string,
        location: (p?.location || '') as string,
        yearsOfExperience: (p?.yearsOfExperience || '') as string,
        skills: (p?.skills || []) as string[],
        summary: (p?.professionalSummary || p?.bio || '') as string,
        phoneNumber: p?.phoneNumber as string | undefined,
        linkedinUrl: p?.linkedinUrl as string | undefined,
        portfolioUrl: p?.portfolioUrl as string | undefined,
        searchable: p?.searchable !== false,
      },
    };
  });
}

export type PipelineItem = Awaited<ReturnType<typeof loadItems>>[number];

const matchesSearch = (item: PipelineItem, q: string) =>
  [item.candidate.name, item.candidate.email, item.candidate.title, item.candidate.location, item.job?.title, ...item.candidate.skills]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(q));

// Drop the fields that are only used internally
function publicItem(item: PipelineItem) {
  const { searchable: _searchable, accountStatus: _accountStatus, ...candidate } = item.candidate;
  return { ...item, candidate };
}

export const employerPipelineService = {
  async listForEmployer(employerId: string, query: EmployerPipelineQuery) {
    const { jobId, status, interest, search, sort, page, limit } = query;
    const jobs = await employerJobs(employerId);
    const jobsById = new Map(jobs.map((j) => [String(j._id), j]));
    if (jobId && !jobsById.has(jobId)) throw new AppError('Job not found', 404);

    const filter: Record<string, unknown> = {
      jobId: { $in: jobId ? [new Types.ObjectId(jobId)] : jobs.map((j) => j._id) },
    };
    if (interest === 'NONE') filter.interest = { $exists: false };
    else if (interest) filter.interest = interest;

    let items = jobs.length ? await loadItems(filter, jobsById) : [];
    const q = search?.toLowerCase();
    if (q) items = items.filter((i) => matchesSearch(i, q));

    // Stage counts follow the job, search and interest filters (Indeed shows them on the stage tabs)
    const counts: Record<string, number> = { ALL: items.length };
    for (const s of APPLICATION_STATUSES) counts[s] = 0;
    for (const i of items) counts[i.status] = (counts[i.status] ?? 0) + 1;

    if (status) items = items.filter((i) => i.status === status);
    if (sort === 'oldest') items.reverse();
    // Best AI score first; applicants without a score keep their date order at the end
    if (sort === 'ai') items.sort((a, b) => (b.ai?.score ?? -1) - (a.ai?.score ?? -1));

    const total = items.length;
    const start = (page - 1) * limit;
    return {
      applications: items.slice(start, start + limit).map(publicItem),
      counts,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  // One application for the candidate page (only for the employer's own jobs)
  async getForEmployer(employerId: string, applicationId: string) {
    if (!Types.ObjectId.isValid(applicationId)) throw new AppError('Application not found', 404);
    const jobs = await employerJobs(employerId);
    const jobsById = new Map(jobs.map((j) => [String(j._id), j]));
    const [item] = await loadItems({ _id: new Types.ObjectId(applicationId), jobId: { $in: jobs.map((j) => j._id) } }, jobsById);
    if (!item) throw new AppError('Application not found', 404);
    // The candidate's other applications to this employer (shown on the candidate page)
    const others = item.candidate.id
      ? (await loadItems({ candidateId: new Types.ObjectId(item.candidate.id), jobId: { $in: jobs.map((j) => j._id) } }, jobsById))
          .filter((o) => o.id !== item.id)
          .map((o) => ({ id: o.id, status: o.status, createdAt: o.createdAt, job: o.job }))
      : [];
    // Full AI evaluation for the candidate page (advisory)
    const evaluation: any = await AiMatchEvaluationModel.findOne({ applicationId: item.id })
      .select('overallScore recommendation confidenceLevel recruiterSummary strengths concerns requiredSkillsMatched requiredSkillsMissing preferredSkillsMissing aiModel updatedAt')
      .lean();
    const aiMatch = evaluation
      ? {
          score: evaluation.overallScore,
          recommendation: evaluation.recommendation,
          confidenceLevel: evaluation.confidenceLevel,
          summary: evaluation.recruiterSummary,
          strengths: evaluation.strengths ?? [],
          concerns: evaluation.concerns ?? [],
          requiredSkillsMatched: evaluation.requiredSkillsMatched ?? [],
          requiredSkillsMissing: evaluation.requiredSkillsMissing ?? [],
          model: evaluation.aiModel,
          evaluatedAt: evaluation.updatedAt,
        }
      : null;
    return { application: publicItem(item), otherApplications: others, aiMatch };
  },

  async setInterest(employerId: string, applicationId: string, interest: ApplicationInterest | null) {
    if (!Types.ObjectId.isValid(applicationId)) throw new AppError('Application not found', 404);
    const application = await ApplicationModel.findById(applicationId).select('+interest jobId');
    if (!application) throw new AppError('Application not found', 404);
    const job = await JobModel.findById(application.jobId).select('employerId');
    if (!job || job.employerId.toString() !== employerId) throw new AppError('Forbidden', 403);

    if (interest) application.interest = interest;
    else application.set('interest', undefined);
    await application.save();
    return { application: { id: String(application._id), interest: interest ?? null } };
  },

  async findCandidates(employerId: string, jobId: string) {
    const jobs = await employerJobs(employerId);
    const jobsById = new Map(jobs.map((j) => [String(j._id), j]));
    const job = jobsById.get(jobId);
    if (!job) throw new AppError('Job not found', 404);

    const otherJobIds = jobs.filter((j) => String(j._id) !== jobId).map((j) => j._id);
    if (!otherJobIds.length) return { job: { id: jobId, title: job.title }, matches: [] };

    const [items, alreadyApplied] = await Promise.all([
      loadItems({ jobId: { $in: otherJobIds } }, jobsById),
      ApplicationModel.distinct('candidateId', { jobId: job._id }),
    ]);
    const applied = new Set(alreadyApplied.map(String));

    // One entry per candidate: their latest application, plus every job they applied to
    const byCandidate = new Map<string, { latest: PipelineItem; appliedTo: string[] }>();
    for (const item of items) {
      const cid = item.candidate.id;
      const inactive = item.candidate.accountStatus && item.candidate.accountStatus !== 'ACTIVE';
      if (!cid || applied.has(cid) || !item.candidate.searchable || inactive) continue;
      const entry = byCandidate.get(cid);
      if (entry) entry.appliedTo.push(item.job?.title ?? '');
      else byCandidate.set(cid, { latest: item, appliedTo: [item.job?.title ?? ''] });
    }

    const jobText = [job.title, job.description, job.requirements].filter(Boolean).join(' ');
    const matches = [...byCandidate.values()]
      .map(({ latest, appliedTo }) => {
        const c = latest.candidate;
        const { skillScore, matchedSkills } = calculateSkillScore(job.skills ?? [], c.skills);
        const score = Math.min(
          100,
          skillScore + getTitleMatchScore(job.title, c.title) + getTextMatchScore(jobText, [c.title, c.summary].join(' '))
        );
        return { ...publicItem(latest), match: { score, matchedSkills, appliedTo: [...new Set(appliedTo.filter(Boolean))] } };
      })
      .filter((m) => m.match.score > 0)
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, 50);

    return { job: { id: jobId, title: job.title }, matches };
  },
};
