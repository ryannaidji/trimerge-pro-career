import path from 'path';
import { and, asc, desc, eq, getTableColumns, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import {
  aiMatchEvaluations,
  applications,
  candidateProfiles,
  jobs,
  users,
  type ApplicationRow,
} from '../../db/schema';
import { candidateApplication, isUuid, publicJob, withId } from '../../db/mappers';
import { CreateApplicationInput, UpdateApplicationStatusInput } from './application.schemas';
import { APPLICATION_STATUS_LABELS } from './application.constants';
import {
  sendApplicationStatusUpdatedEmail,
  sendNewApplicationNotificationEmail,
} from '../../lib/mailgun';
import { storeFile } from '../../lib/storage';
import {
  aiMatchService,
  buildJobSnapshot,
  createHash,
  isAiMatchingAvailable,
} from '../ai-matching/ai-match.service';
import { enqueueAiEvaluations } from '../ai-matching/ai-ranking.service';
import { extractResumeText } from '../resumes/resume-parser.service';
import { formatApplication, formatJob } from '../../utils/response-formatters';

type GetApplicationsForJobOptions = {
  page?: number;
  limit?: number;
  sortBy?: string;
  recommendation?: string;
  confidenceLevel?: string;
  aiMatchStatus?: string;
  staleOnly?: boolean;
};

// Application columns without the employer's private interest mark (the old model had select: false)
const { interest: _interest, ...applicationColumns } = getTableColumns(applications);

// Same answer the old CastError handler gave for a malformed id
function assertId(value: string) {
  if (!isUuid(value)) throw new AppError('Invalid identifier', 400);
}

function isUniqueViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

// Application row -> API shape (`_id`, `id`, without interest)
const applicationJson = (row: ApplicationRow | Omit<ApplicationRow, 'interest'>) =>
  formatApplication(withId(candidateApplication(row as ApplicationRow)));

async function findJob(jobId: string) {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  return job ?? null;
}

async function findApplication(applicationId: string) {
  const [application] = await db
    .select(applicationColumns)
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  return application ?? null;
}

async function findUserEmail(userId: string | null) {
  if (!userId) return null;
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return user?.email ?? null;
}

function getAiEvaluationFreshness(input: {
  aiEvaluation: any;
  job: any;
  profile: any;
  application: any;
}) {
  const currentJobContentHash = createHash(buildJobSnapshot(input.job));
  const currentResumeTextHash = createHash(input.profile?.resumeText);
  const currentCoverLetterHash = input.application?.coverLetter
    ? createHash(input.application.coverLetter)
    : undefined;

  const isJobCurrent = input.aiEvaluation?.jobContentHash === currentJobContentHash;
  const isResumeCurrent = input.aiEvaluation?.resumeTextHash === currentResumeTextHash;
  const isCoverLetterCurrent =
    (input.aiEvaluation?.coverLetterHash || undefined) === currentCoverLetterHash;

  const staleReasons: string[] = [];

  if (!isJobCurrent) staleReasons.push('JOB_CHANGED');
  if (!isResumeCurrent) staleReasons.push('RESUME_CHANGED');
  if (!isCoverLetterCurrent) staleReasons.push('COVER_LETTER_CHANGED');

  return {
    isCurrent: staleReasons.length === 0,
    staleReasons,
  };
}

function sanitizeOriginalName(filename: string) {
  return filename
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9.\-_]/g, '');
}

function buildFinalCoverLetterText(input: {
  plainText?: string;
  extractedText?: string;
}) {
  const plainText = input.plainText?.trim();
  const extractedText = input.extractedText?.trim();

  if (plainText && extractedText) {
    return `${plainText}\n\n--- Extracted from uploaded cover letter file ---\n\n${extractedText}`;
  }

  if (plainText) return plainText;
  if (extractedText) return extractedText;

  return undefined;
}

async function assertCandidateProfile(candidateId: string) {
  const [profile] = await db
    .select({ id: candidateProfiles.id })
    .from(candidateProfiles)
    .where(eq(candidateProfiles.userId, candidateId))
    .limit(1);
  if (!profile) {
    throw new AppError('Complete your profile before applying', 403);
  }
}

export const applicationService = {
  async create(
   candidateId: string | null,
  input: CreateApplicationInput,
  resumeFile?: Express.Multer.File,
  coverLetterFile?: Express.Multer.File
) {
  if (!candidateId) {
    throw new AppError('Authentication required', 401);
  }

  assertId(candidateId);
  const [user] = await db
    .select({ accountType: users.accountType })
    .from(users)
    .where(eq(users.id, candidateId))
    .limit(1);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (user.accountType !== 'TALENT') {
    throw new AppError('Forbidden', 403);
  }

  await assertCandidateProfile(candidateId);

  assertId(input.jobId);
  const job = await findJob(input.jobId);

  if (!job) {
    throw new AppError('Job not found', 404);
  }

  if (job.status !== 'OPEN') {
    throw new AppError('Job is not open for applications', 400);
  }

  // Requirements set by the employer in the job-post wizard
  if (job.applicationSettings?.method === 'EMAIL') {
    throw new AppError('This employer receives applications by email', 400);
  }
  if (job.usCitizenRequired) {
    if (input.isUsCitizen === undefined) {
      throw new AppError('Please confirm whether you are a U.S. citizen', 400);
    }
    if (!input.isUsCitizen) {
      throw new AppError('This position requires U.S. citizenship', 403);
    }
  }
  if (job.applicationSettings?.resume === 'REQUIRED' && !resumeFile) {
    const [hasProfileResume] = await db
      .select({ id: candidateProfiles.id })
      .from(candidateProfiles)
      .where(and(
        eq(candidateProfiles.userId, candidateId),
        isNotNull(candidateProfiles.resumeUrl),
        ne(candidateProfiles.resumeUrl, ''),
      ))
      .limit(1);
    if (!hasProfileResume) {
      throw new AppError('A resume is required for this job', 400);
    }
  }

  // Checked first so no file is uploaded for a duplicate; the unique index also guards a race (below)
  const [existing] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.jobId, input.jobId), eq(applications.candidateId, candidateId)))
    .limit(1);

  if (existing) {
    throw new AppError('You have already applied to this job', 409);
  }

  //
  // Resume
  //
  let resumeFileUrl: string | undefined;
  let resumePublicId: string | undefined;
  let resumeOriginalName: string | undefined;
  let resumeMimeType: string | undefined;
  let resumeSize: number | undefined;
  let resumeExtension: string | undefined;

  if (resumeFile) {
    resumeOriginalName = sanitizeOriginalName(resumeFile.originalname);
    resumeMimeType = resumeFile.mimetype;
    resumeSize = resumeFile.size;
    resumeExtension = path.extname(resumeFile.originalname).toLowerCase();

    try {
      const uploadedResume = await storeFile(resumeFile, 'resumes');

      resumeFileUrl = uploadedResume.secure_url;
      resumePublicId = uploadedResume.public_id;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Failed to upload resume', 500);
    }
  }

  
  // Cover Letter
  //
  let coverLetterFileUrl: string | undefined;
  let coverLetterPublicId: string | undefined;
  let coverLetterOriginalName: string | undefined;
  let coverLetterMimeType: string | undefined;
  let coverLetterSize: number | undefined;
  let coverLetterExtension: string | undefined;
  let coverLetterExtractedText: string | undefined;
  let coverLetterTextExtractedAt: Date | undefined;
  let coverLetterParsingStatus: 'NOT_PROVIDED' | 'SUCCESS' | 'FAILED' =
    input.coverLetter ? 'SUCCESS' : 'NOT_PROVIDED';
  let coverLetterParsingError: string | undefined;

  if (coverLetterFile) {
    coverLetterOriginalName = sanitizeOriginalName(
      coverLetterFile.originalname
    );

    coverLetterMimeType = coverLetterFile.mimetype;
    coverLetterSize = coverLetterFile.size;
    coverLetterExtension = path
      .extname(coverLetterFile.originalname)
      .toLowerCase();

    try {
      const uploadedCoverLetter =
        await storeFile(coverLetterFile, 'cover-letters');

      coverLetterFileUrl = uploadedCoverLetter.secure_url;
      coverLetterPublicId = uploadedCoverLetter.public_id;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Failed to upload cover letter to cloud storage',
        500
      );
    }

    try {
      coverLetterExtractedText =
        await extractResumeText(coverLetterFile);

      coverLetterTextExtractedAt = new Date();
      coverLetterParsingStatus = 'SUCCESS';
    } catch (error) {
      coverLetterParsingStatus = input.coverLetter
        ? 'SUCCESS'
        : 'FAILED';

      coverLetterParsingError =
        error instanceof Error
          ? error.message
          : 'Cover letter text extraction failed';
    }
  }

  const finalCoverLetter = buildFinalCoverLetterText({
    plainText: input.coverLetter,
    extractedText: coverLetterExtractedText,
  });

  let application: Omit<ApplicationRow, 'interest'>;
  try {
    [application] = await db.insert(applications).values({
    jobId: input.jobId,
    candidateId,
    coverLetter: finalCoverLetter,
    status: 'PENDING',

    isUsCitizen: job.usCitizenRequired ? input.isUsCitizen : undefined,

    // Resume
    resumeFileUrl,
    resumePublicId,
    resumeOriginalName,
    resumeMimeType,
    resumeSize,
    resumeExtension,

    // Cover letter
    coverLetterFileUrl,
    coverLetterPublicId,
    coverLetterOriginalName,
    coverLetterMimeType,
    coverLetterSize,
    coverLetterExtension,
    coverLetterTextExtractedAt,
    coverLetterParsingStatus,
    coverLetterParsingError,

    aiMatchStatus: 'NOT_STARTED',
  }).returning(applicationColumns) as [Omit<ApplicationRow, 'interest'>];
  } catch (error) {
    // Two requests raced past the check above: the unique (job, candidate) index rejects the second
    if (isUniqueViolation(error)) throw new AppError('You have already applied to this job', 409);
    throw error;
  }

  // AI scoring runs in the background (never blocks the candidate), and only when a recruiter
  // starts it from Candidates › AI ranking, or on apply if AI_MATCHING_ON_APPLY=true.
  const aiEvaluation = null;
  if (process.env.AI_MATCHING_ON_APPLY === 'true') enqueueAiEvaluations([application.id]);

  try {
    const employerEmail = await findUserEmail(job.employerId);

    if (employerEmail) {
      await sendNewApplicationNotificationEmail({
        to: employerEmail,
        jobTitle: job.title,
      });
    }
  } catch (error) {
    console.error(
      'Failed to send new application notification email:',
      error
    );
  }

  return {
    application: {
      ...applicationJson(application),
      jobId: input.jobId,
      employerId: job.employerId,
      job: formatJob(withId(publicJob(job))),
    },
    aiEvaluation,
  };
},

  async getMyApplications(candidateId: string, page = 1, limit = 10) {
    assertId(candidateId);
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      db
        .select({
          application: applicationColumns,
          // Same job fields the old populate() returned
          job: {
            id: jobs.id,
            title: jobs.title,
            description: jobs.description,
            requirements: jobs.requirements,
            location: jobs.location,
            employmentType: jobs.employmentType,
            department: jobs.department,
            status: jobs.status,
            skills: jobs.skills,
            employerId: jobs.employerId,
            createdAt: jobs.createdAt,
            updatedAt: jobs.updatedAt,
          },
        })
        .from(applications)
        .leftJoin(jobs, eq(jobs.id, applications.jobId))
        .where(eq(applications.candidateId, candidateId))
        .orderBy(desc(applications.createdAt))
        .offset(skip)
        .limit(limit),
      db.$count(applications, eq(applications.candidateId, candidateId)),
    ]);

    const formattedApplications = rows.map((row) => {
      const formattedApplication = applicationJson(row.application);
      const job = row.job ? formatJob(withId(row.job)) : null;

      return {
        ...formattedApplication,
        job,
        employerId: job?.employerId,
      };
    });

    return {
      applications: formattedApplications,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getApplicationsForJob(
    employerId: string,
    jobId: string,
    options: GetApplicationsForJobOptions = {}
  ) {
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const sortBy = options.sortBy ?? 'newest';

    assertId(jobId);
    const job = await findJob(jobId);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    const skip = (page - 1) * limit;

    const conditions: SQL[] = [eq(applications.jobId, jobId)];

    if (options.aiMatchStatus) {
      conditions.push(eq(applications.aiMatchStatus, options.aiMatchStatus as ApplicationRow['aiMatchStatus']));
    }

    if (options.recommendation) {
      conditions.push(
        eq(applications.aiRecommendation, options.recommendation as NonNullable<ApplicationRow['aiRecommendation']>)
      );
    }

    const applicationFilter = and(...conditions);

    // MongoDB sorted missing scores lowest: last when descending, first when ascending
    let sort: SQL[] = [desc(applications.createdAt)];

    if (sortBy === 'oldest') {
      sort = [asc(applications.createdAt)];
    }

    if (sortBy === 'aiScore') {
      sort = [sql`${applications.aiOverallScore} desc nulls last`, desc(applications.createdAt)];
    }

    if (sortBy === 'aiScoreLow') {
      sort = [sql`${applications.aiOverallScore} asc nulls first`, desc(applications.createdAt)];
    }

    const [applicationsRaw, totalRaw] = await Promise.all([
      db
        .select({
          application: applicationColumns,
          // Same user fields the old populate() returned
          user: {
            id: users.id,
            email: users.email,
            accountType: users.accountType,
            firstName: users.firstName,
            lastName: users.lastName,
          },
        })
        .from(applications)
        .leftJoin(users, eq(users.id, applications.candidateId))
        .where(applicationFilter)
        .orderBy(...sort),
      db.$count(applications, applicationFilter),
    ]);

    const candidateUserIds = applicationsRaw
      .map((row) => row.user?.id)
      .filter((id): id is string => Boolean(id));

    const applicationIds = applicationsRaw.map((row) => row.application.id);

    const [profiles, aiEvaluations] = await Promise.all([
      candidateUserIds.length
        ? db.select().from(candidateProfiles).where(inArray(candidateProfiles.userId, candidateUserIds))
        : Promise.resolve([]),
      applicationIds.length
        ? db.select().from(aiMatchEvaluations).where(inArray(aiMatchEvaluations.applicationId, applicationIds))
        : Promise.resolve([]),
    ]);

    const profileByUserId = new Map(profiles.map((profile) => [profile.userId, profile]));

    const evaluationByApplicationId = new Map(
      aiEvaluations.map((evaluation) => [evaluation.applicationId, evaluation])
    );

    let enrichedApplications = applicationsRaw.map(({ application, user }) => {
      // Populated candidate in the old shape ({ _id, email, accountType, profile })
      const candidate = user
        ? {
            _id: user.id,
            id: user.id,
            email: user.email,
            accountType: user.accountType,
            profile: { firstName: user.firstName, lastName: user.lastName },
          }
        : null;

      const profile = user ? profileByUserId.get(user.id) : undefined;
      const aiEvaluation = evaluationByApplicationId.get(application.id);

      const aiFreshness = aiEvaluation
        ? getAiEvaluationFreshness({
            aiEvaluation,
            job,
            profile,
            application,
          })
        : null;

      return {
        ...applicationJson(application),
        employerId: job.employerId,

        candidate: {
          user: candidate,
          profile: profile
            ? {
                headline: profile.headline,
                skills: profile.skills,
                experienceLevel: profile.experienceLevel,
                location: profile.location,
                bio: profile.bio,
                resumeUrl: profile.resumeUrl,
                portfolioUrl: profile.portfolioUrl,
                linkedinUrl: profile.linkedinUrl,
                githubUrl: profile.githubUrl,
                phoneNumber: profile.phoneVisible === false ? undefined : profile.phoneNumber,
                jobTitleOrDesiredRole: profile.jobTitleOrDesiredRole,
                yearsOfExperience: profile.yearsOfExperience,
                professionalSummary: profile.professionalSummary,
                resumeParsingStatus: profile.resumeParsingStatus,
                resumeParsingError: profile.resumeParsingError,
                resumeUploadedAt: profile.resumeUploadedAt,
              }
            : null,
        },

        aiMatch: aiEvaluation
          ? {
              status: application.aiMatchStatus,
              overallScore: aiEvaluation.overallScore,
              recommendation: aiEvaluation.recommendation,

              confidenceScore: aiEvaluation.confidenceScore,
              confidenceLevel: aiEvaluation.confidenceLevel,
              confidenceReason: aiEvaluation.confidenceReason,

              scoreBreakdown: aiEvaluation.scoreBreakdown,

              matchedSkills: aiEvaluation.matchedSkills,
              missingSkills: aiEvaluation.missingSkills,

              requiredSkillsMatched: aiEvaluation.requiredSkillsMatched,
              requiredSkillsMissing: aiEvaluation.requiredSkillsMissing,
              preferredSkillsMatched: aiEvaluation.preferredSkillsMatched,
              preferredSkillsMissing: aiEvaluation.preferredSkillsMissing,

              strengths: aiEvaluation.strengths,
              concerns: aiEvaluation.concerns,

              evidence: aiEvaluation.evidence,

              recruiterSummary: aiEvaluation.recruiterSummary,
              detailedRecruiterAnalysis: aiEvaluation.detailedRecruiterAnalysis,

              evaluatedAt: aiEvaluation.createdAt,
              freshness: aiFreshness,
            }
          : {
              status: application.aiMatchStatus,
              overallScore: application.aiOverallScore,
              recommendation: application.aiRecommendation,
              message: application.aiError || 'AI evaluation not available yet.',
            },
      };
    });

    if (options.confidenceLevel) {
      enrichedApplications = enrichedApplications.filter(
        (application: any) => application.aiMatch?.confidenceLevel === options.confidenceLevel
      );
    }

    if (options.staleOnly) {
      enrichedApplications = enrichedApplications.filter(
        (application: any) => application.aiMatch?.freshness?.isCurrent === false
      );
    }

    const filteredTotal = enrichedApplications.length;

    const paginatedApplications = enrichedApplications.slice(skip, skip + limit);

    const formattedJob = formatJob(withId(publicJob(job)));

    return {
      job: formattedJob,
      applications: paginatedApplications,
      emptyState:
        paginatedApplications.length === 0
          ? {
              title: 'No applicants yet',
              message: 'Applications for this job will appear here once candidates start applying.',
            }
          : undefined,
      filters: {
        sortBy,
        recommendation: options.recommendation,
        confidenceLevel: options.confidenceLevel,
        aiMatchStatus: options.aiMatchStatus,
        staleOnly: options.staleOnly ?? false,
      },
      pagination: {
        page,
        limit,
        total: options.confidenceLevel || options.staleOnly ? filteredTotal : totalRaw,
        totalPages: Math.ceil(
          (options.confidenceLevel || options.staleOnly ? filteredTotal : totalRaw) / limit
        ),
      },
    };
  },

  async retryAiMatch(employerId: string, applicationId: string) {
    assertId(applicationId);
    const application = await findApplication(applicationId);

    if (!application) {
      throw new AppError('Application not found', 404);
    }

    const job = await findJob(application.jobId);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    await db
      .update(applications)
      .set({ aiMatchStatus: 'PENDING', aiError: null })
      .where(eq(applications.id, applicationId));

    if (!isAiMatchingAvailable()) {
      throw new AppError('AI matching is disabled. Use the skill match on the employer dashboard instead.', 400);
    }

    const aiEvaluation = await aiMatchService.evaluateApplication(applicationId);

    const updatedApplication = await findApplication(applicationId);

    return {
      message: 'AI match evaluation completed successfully.',
      application: updatedApplication ? applicationJson(updatedApplication) : null,
      aiEvaluation,
    };
  },

  async updateStatus(
    employerId: string,
    applicationId: string,
    input: UpdateApplicationStatusInput
  ) {
    assertId(applicationId);
    const application = await findApplication(applicationId);

    if (!application) {
      throw new AppError('Application not found', 404);
    }

    const job = await findJob(application.jobId);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    const [updated] = await db
      .update(applications)
      .set({ status: input.status })
      .where(eq(applications.id, applicationId))
      .returning(applicationColumns);

    try {
      const candidateEmail = await findUserEmail(application.candidateId);

      if (candidateEmail) {
        await sendApplicationStatusUpdatedEmail({
          to: candidateEmail,
          jobTitle: job.title,
          // Readable stage name (e.g. "Interviewing") instead of the internal code
          status: APPLICATION_STATUS_LABELS[input.status] ?? input.status,
        });
      }
    } catch (error) {
      console.error('Failed to send application status update email:', error);
    }

    // Same document the old code returned (with `_id`, without the private interest mark)
    return { application: withId(updated ?? { ...application, status: input.status }) };
  },
};
