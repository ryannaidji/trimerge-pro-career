import { aliasedTable, and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client';
import { applications, bookmarks, candidateProfiles, jobs, users, type ApplicationRow, type UserRow } from '../../db/schema';
import { publicJob, toUser } from '../../db/mappers';
import { AppError } from '../../utils/app-error';
import { assertId, pageParams } from '../jobs/job.service';
import { EmployerApplicantsQueryInput } from './dashboard.schemas';
import { formatApplication, formatJob } from '../../utils/response-formatters';

function normalizeText(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function tokenize(value?: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/i)
    .map((token) => token.trim())
    .filter(Boolean);
}

export function uniqueNormalizedSkills(skills: string[] = []): string[] {
  return [...new Set(skills.map((skill) => normalizeText(skill)).filter(Boolean))];
}

export function getTitleMatchScore(jobTitle?: string, candidateTitle?: string): number {
  const jobTokens = tokenize(jobTitle);
  const candidateTokens = tokenize(candidateTitle);

  if (jobTokens.length === 0 || candidateTokens.length === 0) {
    return 0;
  }

  const overlap = jobTokens.filter((token) => candidateTokens.includes(token)).length;
  return Math.min(20, overlap * 10);
}

export function getTextMatchScore(jobText: string, candidateText: string): number {
  const jobTokens = tokenize(jobText);
  const candidateTokens = tokenize(candidateText);

  if (jobTokens.length === 0 || candidateTokens.length === 0) {
    return 0;
  }

  const overlap = jobTokens.filter((token) => candidateTokens.includes(token)).length;
  return Math.min(20, overlap * 2);
}

export function calculateSkillScore(jobSkills: string[], candidateSkills: string[]) {
  const normalizedJobSkills = uniqueNormalizedSkills(jobSkills);
  const normalizedCandidateSkills = uniqueNormalizedSkills(candidateSkills);

  if (normalizedJobSkills.length === 0) {
    return {
      skillScore: 0,
      matchedSkills: [],
      missingSkills: [],
    };
  }

  const matchedSkills = normalizedJobSkills.filter((skill) =>
    normalizedCandidateSkills.includes(skill)
  );
  const missingSkills = normalizedJobSkills.filter(
    (skill) => !normalizedCandidateSkills.includes(skill)
  );

  const skillRatio = matchedSkills.length / normalizedJobSkills.length;
  const skillScore = Math.round(skillRatio * 60);

  return {
    skillScore,
    matchedSkills,
    missingSkills,
  };
}

const COUNTED_STATUSES = ['PENDING', 'REVIEWED', 'SHORTLISTED', 'REJECTED', 'HIRED'] as const;

// count(*) of the applications with this status
const statusCount = (status: ApplicationRow['status']) =>
  sql<number>`count(*) FILTER (WHERE ${applications.status} = ${status})`.mapWith(Number);

// Totals per application status, in one grouped query
function applicationCounts(where: SQL, employerJobsOnly: boolean) {
  const query = db
    .select({
      totalApplications: count(),
      pendingApplications: statusCount(COUNTED_STATUSES[0]),
      reviewedApplications: statusCount(COUNTED_STATUSES[1]),
      shortlistedApplications: statusCount(COUNTED_STATUSES[2]),
      rejectedApplications: statusCount(COUNTED_STATUSES[3]),
      hiredApplications: statusCount(COUNTED_STATUSES[4]),
    })
    .from(applications);
  return (employerJobsOnly ? query.innerJoin(jobs, eq(jobs.id, applications.jobId)) : query)
    .where(where)
    .then(([row]) => ({
      totalApplications: row?.totalApplications ?? 0,
      pendingApplications: row?.pendingApplications ?? 0,
      reviewedApplications: row?.reviewedApplications ?? 0,
      shortlistedApplications: row?.shortlistedApplications ?? 0,
      rejectedApplications: row?.rejectedApplications ?? 0,
      hiredApplications: row?.hiredApplications ?? 0,
    }));
}

async function requireAccount(userId: string, accountType: UserRow['accountType']) {
  assertId(userId);
  const [user] = await db.select({ accountType: users.accountType }).from(users).where(eq(users.id, userId)).limit(1);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (user.accountType !== accountType) {
    throw new AppError('Forbidden', 403);
  }
}

// The job fields the dashboards always showed with an application
const jobSummary = {
  id: jobs.id,
  title: jobs.title,
  location: jobs.location,
  employmentType: jobs.employmentType,
  status: jobs.status,
};

const candidateUser = aliasedTable(users, 'candidate_user');

// The candidate fields the dashboards always showed: id, email and profile
const candidateSummary = {
  id: candidateUser.id,
  email: candidateUser.email,
  firstName: candidateUser.firstName,
  lastName: candidateUser.lastName,
  phone: candidateUser.phone,
  companyName: candidateUser.companyName,
  avatarUrl: candidateUser.avatarUrl,
};

type CandidateSummaryRow = { id: string; email: string } & Pick<
  UserRow,
  'firstName' | 'lastName' | 'phone' | 'companyName' | 'avatarUrl'
>;

function formatCandidate(row: CandidateSummaryRow | null) {
  if (!row) return null;
  const { profile } = toUser(row as UserRow);
  return { _id: row.id, id: row.id, email: row.email, profile };
}

// Application without the employer's private mark and the extracted resume text
function applicationFields(row: ApplicationRow) {
  const { interest: _interest, resumeText: _resumeText, ...rest } = row;
  return rest;
}

// Recent applications to the employer's jobs, with the job and the candidate
function employerApplications(where: SQL) {
  return db
    .select({ application: applications, job: jobSummary, candidate: candidateSummary })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .leftJoin(candidateUser, eq(candidateUser.id, applications.candidateId))
    .where(where)
    .orderBy(desc(applications.createdAt), desc(applications.id));
}

export const dashboardService = {
  async getCandidateSummary(userId: string) {
    await requireAccount(userId, 'TALENT');

    const [counts, totalBookmarks, recentApplications] = await Promise.all([
      applicationCounts(eq(applications.candidateId, userId), false),
      db.$count(bookmarks, eq(bookmarks.candidateId, userId)),
      db
        .select({ application: applications, job: jobSummary })
        .from(applications)
        .leftJoin(jobs, eq(jobs.id, applications.jobId))
        .where(eq(applications.candidateId, userId))
        .orderBy(desc(applications.createdAt), desc(applications.id))
        .limit(5),
    ]);

    return {
      summary: {
        ...counts,
        totalBookmarks,
      },
      recentApplications: recentApplications.map(({ application, job }) => ({
        ...formatApplication(applicationFields(application)),
        job: formatJob(job),
      })),
    };
  },

  async getEmployerSummary(userId: string) {
    await requireAccount(userId, 'EMPLOYER');

    const byStatus = (status: 'OPEN' | 'CLOSED' | 'DRAFT') =>
      sql<number>`count(*) FILTER (WHERE ${jobs.status} = ${status})`.mapWith(Number);
    const ownJobs = eq(jobs.employerId, userId);

    const [[jobCounts], counts, recentApplications] = await Promise.all([
      db
        .select({ totalJobs: count(), openJobs: byStatus('OPEN'), closedJobs: byStatus('CLOSED'), draftJobs: byStatus('DRAFT') })
        .from(jobs)
        .where(ownJobs),
      applicationCounts(ownJobs, true),
      employerApplications(ownJobs).limit(5),
    ]);

    return {
      summary: {
        totalJobs: jobCounts?.totalJobs ?? 0,
        openJobs: jobCounts?.openJobs ?? 0,
        closedJobs: jobCounts?.closedJobs ?? 0,
        draftJobs: jobCounts?.draftJobs ?? 0,
        ...counts,
      },
      recentApplications: recentApplications.map(({ application, job }) => ({
        ...formatApplication(applicationFields(application)),
        job: formatJob(job),
      })),
    };
  },

  async getEmployerRecentApplications(userId: string) {
    await requireAccount(userId, 'EMPLOYER');

    const recentApplications = await employerApplications(eq(jobs.employerId, userId)).limit(10);

    return {
      recentApplications: recentApplications.map(({ application, job }) => ({
        ...formatApplication(applicationFields(application)),
        job: formatJob(job),
      })),
    };
  },

  async getEmployerApplicants(userId: string, query: EmployerApplicantsQueryInput) {
    await requireAccount(userId, 'EMPLOYER');

    const { status, jobId } = query;
    const { page, limit, offset } = pageParams(query.page, query.limit, 10);

    const employerJobs = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.employerId, userId));
    const employerJobIds = employerJobs.map((job) => job.id);

    if (employerJobIds.length === 0) {
      return {
        applicants: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      };
    }

    if (jobId && !employerJobIds.includes(jobId)) {
      throw new AppError('Forbidden', 403);
    }

    const conditions: SQL[] = [eq(jobs.employerId, userId)];
    if (status) conditions.push(eq(applications.status, String(status) as ApplicationRow['status']));
    if (jobId) conditions.push(eq(applications.jobId, jobId));
    const where = and(...conditions)!;

    const [rows, [totalRow]] = await Promise.all([
      employerApplications(where).offset(offset).limit(limit),
      db.select({ total: count() }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(where),
    ]);
    const total = totalRow?.total ?? 0;

    const applicants = rows.map(({ application, job, candidate }) => ({
      applicationId: application.id,
      status: application.status,
      coverLetter: application.coverLetter,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
      job: formatJob(job),
      candidate: formatCandidate(candidate),
    }));

    return {
      applicants,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getEmployerCandidateMatches(userId: string, jobId: string) {
    await requireAccount(userId, 'EMPLOYER');

    assertId(jobId);
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId !== userId) {
      throw new AppError('Forbidden', 403);
    }

    // Same privacy rules as talent search (#41, #60): only active candidates who chose to be visible to
    // employers, and only the data needed to shortlist (no email, phone or resume text).
    const candidateRows = await db
      .select({
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        skills: candidateProfiles.skills,
        jobTitleOrDesiredRole: candidateProfiles.jobTitleOrDesiredRole,
        headline: candidateProfiles.headline,
        location: candidateProfiles.location,
        yearsOfExperience: candidateProfiles.yearsOfExperience,
        professionalSummary: candidateProfiles.professionalSummary,
        bio: candidateProfiles.bio,
      })
      .from(candidateProfiles)
      .innerJoin(users, eq(users.id, candidateProfiles.userId))
      .where(and(eq(candidateProfiles.searchable, true), eq(users.accountType, 'TALENT'), eq(users.status, 'ACTIVE')))
      .orderBy(desc(candidateProfiles.updatedAt));

    const jobSkills = uniqueNormalizedSkills(job.skills || []);
    const jobText = [job.title, job.description, job.requirements, job.location].filter(Boolean).join(' ');

    const matches = candidateRows
      .map((profile) => {
        const candidateSkills = uniqueNormalizedSkills(profile.skills || []);
        const { skillScore, matchedSkills, missingSkills } = calculateSkillScore(jobSkills, candidateSkills);

        const titleScore = getTitleMatchScore(job.title, profile.jobTitleOrDesiredRole || profile.headline || undefined);
        const textScore = getTextMatchScore(
          jobText,
          [profile.professionalSummary, profile.bio, profile.jobTitleOrDesiredRole, profile.headline]
            .filter(Boolean)
            .join(' ')
        );

        const matchScore = Math.min(100, skillScore + titleScore + textScore);

        return {
          candidate: {
            id: profile.userId,
            name: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
          },
          candidateProfile: {
            jobTitleOrDesiredRole: profile.jobTitleOrDesiredRole,
            headline: profile.headline,
            location: profile.location,
            yearsOfExperience: profile.yearsOfExperience,
            skills: profile.skills,
          },
          matchScore,
          matchedSkills,
          missingSkills,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    return {
      job: formatJob(publicJob(job)),
      totalMatches: matches.length,
      matches,
    };
  },
};
