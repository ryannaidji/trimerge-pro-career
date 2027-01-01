import crypto from 'crypto';
import { eq, gte } from 'drizzle-orm';
import { AppError } from '../../utils/app-error';
import { db } from '../../db/client';
import { aiMatchEvaluations, applications, candidateProfiles, jobs, type ApplicationRow } from '../../db/schema';
import { isUuid, withId } from '../../db/mappers';
import { AI_MATCH_PROMPT_VERSION, buildAiMatchPrompt } from './ai-match.prompt';
import {
  AiConfidenceLevel,
  AiRecommendation,
  EvidenceMatchLevel,
  EvidenceSource,
} from './ai-match.types';
import { generateJson, getLlmConfig, llmLabel } from './llm-client';

// Hard cap on AI evaluations per calendar month (#33). With a paid provider, also set the same
// limit as a spending limit in the provider's dashboard; this cap stops calls before the bill does.
const monthlyLimit = () => Number(process.env.AI_MATCHING_MONTHLY_LIMIT || 500);

/**
 * AI matching is opt-in: it runs only when AI_MATCHING_ENABLED=true AND the LLM provider is
 * configured (see llm-client.ts). Otherwise it is skipped, never a 500, and no API is called.
 */
export function isAiMatchingAvailable() {
  return process.env.AI_MATCHING_ENABLED === 'true' && getLlmConfig().configured;
}

export function createHash(value: unknown) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(value ?? ''))
    .digest('hex');
}

// Empty columns are left out (as MongoDB did) so the content hash of an unchanged job stays the same
export function buildJobSnapshot(job: any) {
  return {
    title: job.title,
    description: job.description,
    requirements: job.requirements ?? undefined,
    skills: job.skills || [],
    location: job.location ?? undefined,
    employmentType: job.employmentType ?? undefined,
    department: job.department ?? undefined,
  };
}

// Sets AI fields on one application
function updateApplication(applicationId: string, values: Partial<ApplicationRow>) {
  return db.update(applications).set(values).where(eq(applications.id, applicationId));
}

// JSON Schema of the answer: enforced by Claude (structured outputs), described in the prompt for others
const AI_MATCH_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    overallScore: {
      type: 'number',
    },
    confidenceScore: {
      type: 'number',
    },
    confidenceReason: {
      type: 'string',
    },
    scoreBreakdown: {
      type: 'object',
      additionalProperties: false,
      properties: {
        skills: { type: 'number' },
        experience: { type: 'number' },
        education: { type: 'number' },
        seniority: { type: 'number' },
        locationFit: { type: 'number' },
        resumeQuality: { type: 'number' },
        coverLetterAlignment: { type: 'number' },
      },
      required: [
        'skills',
        'experience',
        'education',
        'seniority',
        'locationFit',
        'resumeQuality',
        'coverLetterAlignment',
      ],
    },
    matchedSkills: {
      type: 'array',
      items: { type: 'string' },
    },
    missingSkills: {
      type: 'array',
      items: { type: 'string' },
    },
    requiredSkillsMatched: {
      type: 'array',
      items: { type: 'string' },
    },
    requiredSkillsMissing: {
      type: 'array',
      items: { type: 'string' },
    },
    preferredSkillsMatched: {
      type: 'array',
      items: { type: 'string' },
    },
    preferredSkillsMissing: {
      type: 'array',
      items: { type: 'string' },
    },
    strengths: {
      type: 'array',
      items: { type: 'string' },
    },
    concerns: {
      type: 'array',
      items: { type: 'string' },
    },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          criterion: { type: 'string' },
          matchLevel: {
            type: 'string',
            enum: ['STRONG', 'MODERATE', 'WEAK', 'MISSING'],
          },
          evidence: { type: 'string' },
          source: {
            type: 'string',
            enum: [
              'RESUME',
              'COVER_LETTER',
              'PROFILE',
              'JOB_DESCRIPTION',
              'INFERRED',
            ],
          },
        },
        required: ['criterion', 'matchLevel', 'evidence', 'source'],
      },
    },
    recruiterSummary: {
      type: 'string',
    },
    detailedRecruiterAnalysis: {
      type: 'string',
    },
    candidateMessage: {
      type: 'string',
    },
  },
  required: [
    'overallScore',
    'confidenceScore',
    'confidenceReason',
    'scoreBreakdown',
    'matchedSkills',
    'missingSkills',
    'requiredSkillsMatched',
    'requiredSkillsMissing',
    'preferredSkillsMatched',
    'preferredSkillsMissing',
    'strengths',
    'concerns',
    'evidence',
    'recruiterSummary',
    'detailedRecruiterAnalysis',
    'candidateMessage',
  ],
};

function getRecommendation(overallScore: number): AiRecommendation {
  if (overallScore >= 85) return 'STRONG_MATCH';
  if (overallScore >= 70) return 'GOOD_MATCH';
  if (overallScore >= 50) return 'PARTIAL_MATCH';
  return 'LOW_MATCH';
}

function getConfidenceLevel(confidenceScore: number): AiConfidenceLevel {
  if (confidenceScore >= 80) return 'HIGH';
  if (confidenceScore >= 50) return 'MEDIUM';
  return 'LOW';
}

function clampScore(score: number) {
  const numericScore = Number(score);

  if (Number.isNaN(numericScore)) return 0;

  return Math.max(0, Math.min(100, Math.round(numericScore)));
}

function safeStringArray(value: unknown, limit: number) {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function normalizeEvidence(value: unknown) {
  if (!Array.isArray(value)) return [];

  const allowedSources: EvidenceSource[] = [
    'RESUME',
    'COVER_LETTER',
    'PROFILE',
    'JOB_DESCRIPTION',
    'INFERRED',
  ];

  const allowedMatchLevels: EvidenceMatchLevel[] = [
    'STRONG',
    'MODERATE',
    'WEAK',
    'MISSING',
  ];

  return value
    .filter((item) => item && typeof item === 'object')
    .map((item: any) => {
      const source = allowedSources.includes(item.source) ? item.source : 'INFERRED';
      const matchLevel = allowedMatchLevels.includes(item.matchLevel)
        ? item.matchLevel
        : 'WEAK';

      return {
        criterion:
          typeof item.criterion === 'string' && item.criterion.trim()
            ? item.criterion.trim()
            : 'Unspecified criterion',
        matchLevel,
        evidence:
          typeof item.evidence === 'string' && item.evidence.trim()
            ? item.evidence.trim()
            : 'No specific evidence provided.',
        source,
      };
    })
    .slice(0, 15);
}

function normalizeAiResult(result: any) {
  const overallScore = clampScore(result.overallScore);
  const confidenceScore = clampScore(result.confidenceScore);

  return {
    overallScore,
    recommendation: getRecommendation(overallScore),

    confidenceScore,
    confidenceLevel: getConfidenceLevel(confidenceScore),
    confidenceReason:
      typeof result.confidenceReason === 'string' && result.confidenceReason.trim()
        ? result.confidenceReason.trim()
        : 'Confidence was estimated based on the available resume, profile, cover letter, and job description evidence.',

    scoreBreakdown: {
      skills: clampScore(result.scoreBreakdown?.skills),
      experience: clampScore(result.scoreBreakdown?.experience),
      education: clampScore(result.scoreBreakdown?.education),
      seniority: clampScore(result.scoreBreakdown?.seniority),
      locationFit: clampScore(result.scoreBreakdown?.locationFit),
      resumeQuality: clampScore(result.scoreBreakdown?.resumeQuality),
      coverLetterAlignment: clampScore(result.scoreBreakdown?.coverLetterAlignment),
    },

    matchedSkills: safeStringArray(result.matchedSkills, 20),
    missingSkills: safeStringArray(result.missingSkills, 20),

    requiredSkillsMatched: safeStringArray(result.requiredSkillsMatched, 20),
    requiredSkillsMissing: safeStringArray(result.requiredSkillsMissing, 20),
    preferredSkillsMatched: safeStringArray(result.preferredSkillsMatched, 20),
    preferredSkillsMissing: safeStringArray(result.preferredSkillsMissing, 20),

    strengths: safeStringArray(result.strengths, 10),
    concerns: safeStringArray(result.concerns, 10),

    evidence: normalizeEvidence(result.evidence),

    recruiterSummary:
      typeof result.recruiterSummary === 'string' && result.recruiterSummary.trim()
        ? result.recruiterSummary.trim()
        : 'AI evaluation completed.',

    detailedRecruiterAnalysis:
      typeof result.detailedRecruiterAnalysis === 'string' &&
      result.detailedRecruiterAnalysis.trim()
        ? result.detailedRecruiterAnalysis.trim()
        : 'The candidate was evaluated against the job description using available resume, profile, and cover letter information.',

    candidateMessage:
      typeof result.candidateMessage === 'string' && result.candidateMessage.trim()
        ? result.candidateMessage.trim()
        : 'Thank you for applying. Your application has been received and is under review.',
  };
}

export const aiMatchService = {
  async evaluateApplication(applicationId: string) {
    if (!isAiMatchingAvailable()) {
      return null;
    }

    if (!isUuid(applicationId)) {
      throw new AppError('Application not found', 404);
    }

    const [application] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!application) {
      throw new AppError('Application not found', 404);
    }

    const [[job], [candidateProfile]] = await Promise.all([
      db.select().from(jobs).where(eq(jobs.id, application.jobId)).limit(1),
      application.candidateId
        ? db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, application.candidateId)).limit(1)
        : Promise.resolve([]),
    ]);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (!candidateProfile) {
      await updateApplication(applicationId, {
        aiMatchStatus: 'SKIPPED',
        aiError: 'Candidate profile not found',
      });

      return null;
    }

    if (
      candidateProfile.resumeParsingStatus !== 'SUCCESS' ||
      !candidateProfile.resumeText ||
      candidateProfile.resumeText.trim().length < 50
    ) {
      await updateApplication(applicationId, {
        aiMatchStatus: 'SKIPPED',
        aiError: 'Candidate resume text is not available',
      });

      return null;
    }

    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const usedThisMonth = await db.$count(aiMatchEvaluations, gte(aiMatchEvaluations.createdAt, startOfMonth));
    if (usedThisMonth >= monthlyLimit()) {
      await updateApplication(applicationId, { aiMatchStatus: 'SKIPPED', aiError: 'Monthly AI evaluation limit reached' });
      return null;
    }

    await updateApplication(applicationId, { aiMatchStatus: 'PENDING', aiError: null });

    const prompt = buildAiMatchPrompt({
      jobTitle: job.title,
      jobDescription: job.description,
      jobRequirements: job.requirements ?? undefined,
      jobSkills: job.skills || [],
      jobLocation: job.location ?? undefined,
      employmentType: job.employmentType,
      candidateResumeText: candidateProfile.resumeText,
      candidateCoverLetter: application.coverLetter ?? undefined,
      candidateProfile: {
        headline: candidateProfile.headline ?? undefined,
        skills: candidateProfile.skills,
        experienceLevel: candidateProfile.experienceLevel ?? undefined,
        location: candidateProfile.location ?? undefined,
        bio: candidateProfile.bio ?? undefined,
        jobTitleOrDesiredRole: candidateProfile.jobTitleOrDesiredRole ?? undefined,
        yearsOfExperience: candidateProfile.yearsOfExperience ?? undefined,
        professionalSummary: candidateProfile.professionalSummary ?? undefined,
      },
    });

    const jobSnapshot = buildJobSnapshot(job);
    const resumeTextHash = createHash(candidateProfile.resumeText);
    const coverLetterHash = application.coverLetter ? createHash(application.coverLetter) : undefined;
    const jobContentHash = createHash(jobSnapshot);

    try {
      const rawResult = await generateJson(prompt, AI_MATCH_SCHEMA);

      const normalizedResult = normalizeAiResult(rawResult);

      const values = {
        applicationId: application.id,
        // A candidate whose account was deleted cannot be evaluated: the profile lookup above already failed
        candidateId: application.candidateId!,
        jobId: application.jobId,

        overallScore: normalizedResult.overallScore,
        recommendation: normalizedResult.recommendation,

        confidenceScore: normalizedResult.confidenceScore,
        confidenceLevel: normalizedResult.confidenceLevel,
        confidenceReason: normalizedResult.confidenceReason,

        scoreBreakdown: normalizedResult.scoreBreakdown,

        matchedSkills: normalizedResult.matchedSkills,
        missingSkills: normalizedResult.missingSkills,

        requiredSkillsMatched: normalizedResult.requiredSkillsMatched,
        requiredSkillsMissing: normalizedResult.requiredSkillsMissing,
        preferredSkillsMatched: normalizedResult.preferredSkillsMatched,
        preferredSkillsMissing: normalizedResult.preferredSkillsMissing,

        strengths: normalizedResult.strengths,
        concerns: normalizedResult.concerns,

        evidence: normalizedResult.evidence,

        recruiterSummary: normalizedResult.recruiterSummary,
        detailedRecruiterAnalysis: normalizedResult.detailedRecruiterAnalysis,
        candidateMessage: normalizedResult.candidateMessage,

        jobSnapshot,
        resumeTextHash,
        coverLetterHash: coverLetterHash ?? null,
        jobContentHash,

        aiModel: llmLabel(),
        promptVersion: AI_MATCH_PROMPT_VERSION,
        rawResponse: rawResult,
      };

      // One evaluation per application: insert, or replace the previous one (createdAt is kept)
      const evaluation = await db.transaction(async (tx) => {
        const [saved] = await tx
          .insert(aiMatchEvaluations)
          .values(values)
          .onConflictDoUpdate({
            target: aiMatchEvaluations.applicationId,
            set: { ...values, updatedAt: new Date() },
          })
          .returning();

        // Copy the score onto the application (list sorting and filters)
        await tx
          .update(applications)
          .set({
            aiMatchStatus: 'COMPLETED',
            aiEvaluationId: saved!.id,
            aiOverallScore: normalizedResult.overallScore,
            aiRecommendation: normalizedResult.recommendation,
            aiEvaluatedAt: new Date(),
            aiError: null,
          })
          .where(eq(applications.id, applicationId));

        return saved!;
      });

      return withId(evaluation);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI matching failed';

      await updateApplication(applicationId, {
        aiMatchStatus: 'FAILED',
        aiError: message,
      });

      throw new AppError(`AI matching failed: ${message}`, 500);
    }
  },
};