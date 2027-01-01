// Employer portal "Candidates" (phase 3, inspired by Indeed "Manage candidates" / "Find candidates").
// - listForEmployer: applications across the employer's jobs (or one job) with stage counts,
//   search, private interest filter, sort and pagination.
// - setInterest: the employer's private ✓ / ? / ✗ mark (no email to the candidate).
// - findCandidates: people who applied to the employer's OTHER jobs and fit this one (rule-based,
//   no AI), excluding candidates hidden from talent search and those who already applied.
// Author: Ryan Naidji
import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import { aiMatchEvaluations, applications, candidateProfiles, jobs, users } from '../../db/schema';
import { isUuid } from '../../db/mappers';
import { calculateSkillScore, getTextMatchScore, getTitleMatchScore } from '../dashboard/dashboard.service';
import { APPLICATION_STATUSES, ApplicationInterest } from './application.constants';
import { EmployerPipelineQuery } from './application.schemas';

// Upper bound of applications loaded for one request (search runs over names, skills and titles)
const MAX_SCAN = 5000;

type JobLite = {
  id: string;
  title: string;
  location: string | null;
  status: string;
  skills: string[];
  description: string;
  requirements: string | null;
};

async function employerJobs(employerId: string): Promise<JobLite[]> {
  return db
    .select({
      id: jobs.id,
      title: jobs.title,
      location: jobs.location,
      status: jobs.status,
      skills: jobs.skills,
      description: jobs.description,
      requirements: jobs.requirements,
    })
    .from(jobs)
    .where(eq(jobs.employerId, employerId));
}

// `job_id IN (...)`; an employer without jobs matches nothing
const inJobs = (jobIds: string[]) => (jobIds.length ? inArray(applications.jobId, jobIds) : sql`false`);

/** Applications + candidate user + profile, shaped for the portal. */
async function loadItems(where: SQL | undefined, jobsById: Map<string, JobLite>) {
  const apps = await db
    .select({
      id: applications.id,
      jobId: applications.jobId,
      status: applications.status,
      interest: applications.interest,
      createdAt: applications.createdAt,
      updatedAt: applications.updatedAt,
      coverLetter: applications.coverLetter,
      resumeFileUrl: applications.resumeFileUrl,
      coverLetterFileUrl: applications.coverLetterFileUrl,
      isUsCitizen: applications.isUsCitizen,
      aiMatchStatus: applications.aiMatchStatus,
      aiOverallScore: applications.aiOverallScore,
      aiRecommendation: applications.aiRecommendation,
      user: {
        id: users.id,
        email: users.email,
        status: users.status,
        firstName: users.firstName,
        lastName: users.lastName,
      },
    })
    .from(applications)
    .leftJoin(users, eq(users.id, applications.candidateId))
    .where(where)
    .orderBy(desc(applications.createdAt))
    .limit(MAX_SCAN);

  const userIds = [...new Set(apps.map((a) => a.user?.id).filter((id): id is string => Boolean(id)))];
  const profiles = userIds.length
    ? await db
        .select({
          userId: candidateProfiles.userId,
          headline: candidateProfiles.headline,
          jobTitleOrDesiredRole: candidateProfiles.jobTitleOrDesiredRole,
          location: candidateProfiles.location,
          yearsOfExperience: candidateProfiles.yearsOfExperience,
          skills: candidateProfiles.skills,
          professionalSummary: candidateProfiles.professionalSummary,
          bio: candidateProfiles.bio,
          phoneNumber: candidateProfiles.phoneNumber,
          phoneVisible: candidateProfiles.phoneVisible,
          linkedinUrl: candidateProfiles.linkedinUrl,
          portfolioUrl: candidateProfiles.portfolioUrl,
          resumeUrl: candidateProfiles.resumeUrl,
          searchable: candidateProfiles.searchable,
        })
        .from(candidateProfiles)
        .where(inArray(candidateProfiles.userId, userIds))
    : [];
  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));

  return apps.map((a) => {
    const user = a.user;
    const p = user ? profileByUser.get(user.id) ?? null : null;
    const job = jobsById.get(a.jobId);
    return {
      id: a.id,
      status: a.status as string,
      interest: (a.interest ?? null) as ApplicationInterest | null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      coverLetter: a.coverLetter ?? undefined,
      resumeFileUrl: a.resumeFileUrl || p?.resumeUrl || undefined,
      coverLetterFileUrl: a.coverLetterFileUrl ?? undefined,
      isUsCitizen: a.isUsCitizen ?? undefined,
      // Advisory AI match score, when the applicant has been scored (Candidates › AI ranking)
      ai: a.aiMatchStatus === 'COMPLETED' && typeof a.aiOverallScore === 'number'
        ? { score: a.aiOverallScore, recommendation: a.aiRecommendation as string }
        : null,
      job: job ? { id: job.id, title: job.title, location: job.location ?? '' } : null,
      candidate: {
        id: user ? user.id : null,
        name: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Candidate',
        email: user?.email,
        accountStatus: user?.status,
        title: p?.jobTitleOrDesiredRole || p?.headline || '',
        location: p?.location || '',
        yearsOfExperience: p?.yearsOfExperience || '',
        skills: p?.skills || [],
        summary: p?.professionalSummary || p?.bio || '',
        phoneNumber: p?.phoneVisible === false ? undefined : p?.phoneNumber ?? undefined,
        linkedinUrl: p?.linkedinUrl ?? undefined,
        portfolioUrl: p?.portfolioUrl ?? undefined,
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
    const jobsById = new Map(jobs.map((j) => [j.id, j]));
    if (jobId && !jobsById.has(jobId)) throw new AppError('Job not found', 404);

    const conditions: SQL[] = [inJobs(jobId ? [jobId] : jobs.map((j) => j.id))];
    if (interest === 'NONE') conditions.push(isNull(applications.interest));
    else if (interest) conditions.push(eq(applications.interest, interest));

    let items = jobs.length ? await loadItems(and(...conditions), jobsById) : [];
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
    if (!isUuid(applicationId)) throw new AppError('Application not found', 404);
    const jobs = await employerJobs(employerId);
    const jobsById = new Map(jobs.map((j) => [j.id, j]));
    const jobIds = jobs.map((j) => j.id);
    const [item] = await loadItems(and(eq(applications.id, applicationId), inJobs(jobIds)), jobsById);
    if (!item) throw new AppError('Application not found', 404);
    // The candidate's other applications to this employer (shown on the candidate page)
    const others = item.candidate.id
      ? (await loadItems(and(eq(applications.candidateId, item.candidate.id), inJobs(jobIds)), jobsById))
          .filter((o) => o.id !== item.id)
          .map((o) => ({ id: o.id, status: o.status, createdAt: o.createdAt, job: o.job }))
      : [];
    // Full AI evaluation for the candidate page (advisory)
    const [evaluation] = await db
      .select({
        overallScore: aiMatchEvaluations.overallScore,
        recommendation: aiMatchEvaluations.recommendation,
        confidenceLevel: aiMatchEvaluations.confidenceLevel,
        recruiterSummary: aiMatchEvaluations.recruiterSummary,
        strengths: aiMatchEvaluations.strengths,
        concerns: aiMatchEvaluations.concerns,
        requiredSkillsMatched: aiMatchEvaluations.requiredSkillsMatched,
        requiredSkillsMissing: aiMatchEvaluations.requiredSkillsMissing,
        aiModel: aiMatchEvaluations.aiModel,
        updatedAt: aiMatchEvaluations.updatedAt,
      })
      .from(aiMatchEvaluations)
      .where(eq(aiMatchEvaluations.applicationId, item.id))
      .limit(1);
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
    if (!isUuid(applicationId)) throw new AppError('Application not found', 404);
    const [application] = await db
      .select({ id: applications.id, employerId: jobs.employerId })
      .from(applications)
      .leftJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(applications.id, applicationId))
      .limit(1);
    if (!application) throw new AppError('Application not found', 404);
    if (!application.employerId || application.employerId !== employerId) throw new AppError('Forbidden', 403);

    // null clears the mark
    await db.update(applications).set({ interest: interest ?? null }).where(eq(applications.id, applicationId));
    return { application: { id: application.id, interest: interest ?? null } };
  },

  async findCandidates(employerId: string, jobId: string) {
    const jobs = await employerJobs(employerId);
    const jobsById = new Map(jobs.map((j) => [j.id, j]));
    const job = jobsById.get(jobId);
    if (!job) throw new AppError('Job not found', 404);

    const otherJobIds = jobs.filter((j) => j.id !== jobId).map((j) => j.id);
    if (!otherJobIds.length) return { job: { id: jobId, title: job.title }, matches: [] };

    const [items, alreadyApplied] = await Promise.all([
      loadItems(inJobs(otherJobIds), jobsById),
      db.selectDistinct({ candidateId: applications.candidateId }).from(applications).where(eq(applications.jobId, job.id)),
    ]);
    const applied = new Set(alreadyApplied.map((a) => String(a.candidateId)));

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
        const { skillScore, matchedSkills } = calculateSkillScore(job.skills, c.skills);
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
