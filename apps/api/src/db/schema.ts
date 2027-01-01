// PostgreSQL schema (Drizzle ORM). Replaces the Mongoose models (see docs/postgresql-migration.md).
// Property names are camelCase in TypeScript and snake_case in the database (casing option in db/client.ts).
// Fixed value lists are checked by the database and typed by Drizzle; the API also validates them with Zod.
// Author: Ryan Naidji
import { sql } from 'drizzle-orm';
import {
  boolean, check, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import { ALL_DEPARTMENTS } from '../modules/jobs/departments';
import {
  APPLICATION_METHODS, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, HIRING_TIMEFRAMES, LOCATION_TYPES, PAY_DISPLAYS, PAY_RATES, RESUME_REQUIREMENTS,
} from '../modules/jobs/job.constants';
import { APPLICATION_INTERESTS, APPLICATION_STATUSES } from '../modules/applications/application.constants';
import {
  AVAILABILITY_OPTIONS, EDUCATION_LEVELS, PAY_PERIODS, SECURITY_CLEARANCES,
} from '../modules/candidates/candidate.constants';

/** One job in a candidate's work history (Profile > Experience). Dates are "YYYY-MM". */
export type CandidateExperience = {
  title: string;
  employer?: string | null;
  location?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  current?: boolean;
  description?: string | null;
};

// "IN ('A', 'B')" for a check constraint
const oneOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', '));

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
// Set on every update by the services (db/helpers.ts `touch`)
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());
const textArray = () => text().array().notNull().default(sql`'{}'::text[]`);

export const ACCOUNT_TYPES = ['EMPLOYER', 'TALENT', 'ADMIN'] as const;
export const USER_STATUSES = ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'] as const;
export const JOB_STATUSES = ['OPEN', 'CLOSED', 'DRAFT'] as const;
export const OTP_TYPES = ['VERIFY_EMAIL', 'RESET_PASSWORD'] as const;
export const RESUME_PARSING_STATUSES = ['NOT_UPLOADED', 'PENDING', 'SUCCESS', 'FAILED'] as const;
export const FILE_PARSING_STATUSES = ['NOT_PROVIDED', 'SUCCESS', 'FAILED'] as const;
export const AI_MATCH_STATUSES = ['NOT_STARTED', 'PENDING', 'COMPLETED', 'FAILED', 'SKIPPED'] as const;
export const AI_RECOMMENDATIONS = ['STRONG_MATCH', 'GOOD_MATCH', 'PARTIAL_MATCH', 'LOW_MATCH'] as const;
export const AI_CONFIDENCE_LEVELS = ['HIGH', 'MEDIUM', 'LOW'] as const;

// ── Users ────────────────────────────────────────────────────────────────────
// The API still returns a nested `profile` object (db/mappers.ts `toUser`); the columns are flat here.
export const users = pgTable('users', {
  id: id(),
  email: text().notNull(),
  passwordHash: text().notNull(),
  accountType: text({ enum: ACCOUNT_TYPES }).notNull(),
  isVerified: boolean().notNull().default(false),
  status: text({ enum: USER_STATUSES }).notNull().default('PENDING_VERIFICATION'),
  firstName: text().notNull(),
  lastName: text().notNull(),
  phone: text(),
  companyName: text(),
  avatarUrl: text(),
  lastLoginAt: timestamp({ withTimezone: true }),
  agreedToTermsAt: timestamp({ withTimezone: true }),
  receiveUpdates: boolean().notNull().default(false),
  onboardingStep: integer().notNull().default(1),
  onboardingCompleted: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  // Emails are stored in lower case by the services; the index also enforces it case-insensitively
  uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
  check('users_account_type_check', sql`${t.accountType} IN (${oneOf(ACCOUNT_TYPES)})`),
  check('users_status_check', sql`${t.status} IN (${oneOf(USER_STATUSES)})`),
]);

// ── Profiles ─────────────────────────────────────────────────────────────────
export const candidateProfiles = pgTable('candidate_profiles', {
  id: id(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }).unique(),
  headline: text(),
  skills: textArray(),
  experienceLevel: text(),
  location: text(),
  bio: text(),
  resumeUrl: text(),
  resumePublicId: text(),
  resumeOriginalName: text(),
  resumeMimeType: text(),
  resumeSize: integer(),
  resumeExtension: text(),
  resumeText: text(),
  resumeTextExtractedAt: timestamp({ withTimezone: true }),
  resumeParsingStatus: text({ enum: RESUME_PARSING_STATUSES }).notNull().default('NOT_UPLOADED'),
  resumeParsingError: text(),
  resumeUploadedAt: timestamp({ withTimezone: true }),
  portfolioUrl: text(),
  linkedinUrl: text(),
  githubUrl: text(),
  phoneNumber: text(),
  // "Show my number to recruiters" (Profile > About you); hidden from recruiter views when false
  phoneVisible: boolean().notNull().default(true),
  jobTitleOrDesiredRole: text(),
  yearsOfExperience: text(),
  professionalSummary: text(),
  // Structured location from onboarding; `location` above stays the display string ("Austin, TX")
  // that talent search and AI matching already read (candidate.service.ts `deriveLocation`)
  country: text(),
  city: text(),
  state: text(),
  postalCode: text(),
  willingToRelocate: boolean().notNull().default(false),
  // Job preferences (values in modules/candidates/candidate.constants.ts)
  desiredJobTypes: textArray(),
  desiredWorkSettings: textArray(),
  desiredPayMin: integer(),
  desiredPayPeriod: text({ enum: PAY_PERIODS }),
  availability: text({ enum: AVAILABILITY_OPTIONS }),
  workAuthorized: boolean(),
  requiresSponsorship: boolean(),
  securityClearance: text({ enum: SECURITY_CLEARANCES }),
  // Experience
  educationLevel: text({ enum: EDUCATION_LEVELS }),
  recentJobTitle: text(),
  recentEmployer: text(),
  // Profile page (docs/simplified-candidate-pages.md): several desired titles, schedules, sectors
  // and work history. jobTitleOrDesiredRole / recentJobTitle / recentEmployer mirror the first entries.
  desiredJobTitles: textArray(),
  workSchedules: textArray(),
  workAreas: textArray(),
  experiences: jsonb().$type<CandidateExperience[]>().notNull().default([]),
  // Visible to employers in talent search (#60); candidates can opt out
  searchable: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  check('candidate_profiles_resume_parsing_check', sql`${t.resumeParsingStatus} IN (${oneOf(RESUME_PARSING_STATUSES)})`),
  check('candidate_profiles_pay_period_check', sql`${t.desiredPayPeriod} IN (${oneOf(PAY_PERIODS)})`),
  check('candidate_profiles_availability_check', sql`${t.availability} IN (${oneOf(AVAILABILITY_OPTIONS)})`),
  check('candidate_profiles_clearance_check', sql`${t.securityClearance} IN (${oneOf(SECURITY_CLEARANCES)})`),
  check('candidate_profiles_education_check', sql`${t.educationLevel} IN (${oneOf(EDUCATION_LEVELS)})`),
  check('candidate_profiles_pay_min_check', sql`${t.desiredPayMin} >= 0`),
]);

export const employerProfiles = pgTable('employer_profiles', {
  id: id(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }).unique(),
  companyName: text().notNull(),
  companyWebsite: text(),
  companySize: text(),
  industry: text(),
  location: text(),
  about: text(),
  contactEmail: text(),
  contactPhone: text(),
  yourRole: text(),
  jobTitle: text(),
  companyOverview: text(),
  benefitsAndOpportunities: text(),
  primaryHiringNeeds: textArray(),
  logoUrl: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ── Jobs ─────────────────────────────────────────────────────────────────────
export type JobApplicationSettingsJson = {
  method: (typeof APPLICATION_METHODS)[number];
  email?: string;
  resume: (typeof RESUME_REQUIREMENTS)[number];
  updatesEmail?: string;
  accommodationsContact?: string;
  fairChance: boolean;
  backgroundCheck: boolean;
};

export const DEFAULT_APPLICATION_SETTINGS: JobApplicationSettingsJson = {
  method: 'PLATFORM',
  resume: 'OPTIONAL',
  fairChance: false,
  backgroundCheck: false,
};

export const jobs = pgTable('jobs', {
  id: id(),
  employerId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  description: text().notNull(),
  requirements: text(),
  location: text(),
  employmentType: text({ enum: EMPLOYMENT_TYPES }).notNull(),
  department: text({ enum: ALL_DEPARTMENTS }).notNull(),
  salaryMin: integer(),
  salaryMax: integer(),
  currency: text().default('USD'),
  locationType: text({ enum: LOCATION_TYPES }),
  // Filled from `location` by the API (modules/locations/geo.ts) for the distance and state filters
  latitude: doublePrecision(),
  longitude: doublePrecision(),
  locationState: text(),
  experienceLevel: text({ enum: EXPERIENCE_LEVELS }),
  residencyRequired: boolean().notNull().default(false),
  usCitizenRequired: boolean().notNull().default(false),
  numberOfHires: integer(),
  hiringTimeframe: text({ enum: HIRING_TIMEFRAMES }),
  payDisplay: text({ enum: PAY_DISPLAYS }),
  payRate: text({ enum: PAY_RATES }),
  benefits: textArray(),
  screeningQuestions: textArray(),
  // Application method, resume requirement, contacts and hiring flags (one small settings object per job)
  applicationSettings: jsonb().$type<JobApplicationSettingsJson>().notNull().default(DEFAULT_APPLICATION_SETTINGS),
  skills: textArray(),
  // Private labels the employer uses to group jobs. Never returned to candidates, visitors or admins
  // (the services strip them; see db/mappers.ts `publicJob`).
  tags: textArray(),
  status: text({ enum: JOB_STATUSES }).notNull().default('OPEN'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('jobs_employer_created_idx').on(t.employerId, t.createdAt.desc()),
  index('jobs_tags_idx').using('gin', t.tags),
  index('jobs_public_listing_idx').on(t.status, t.employmentType, t.department, t.createdAt.desc()),
  check('jobs_status_check', sql`${t.status} IN (${oneOf(JOB_STATUSES)})`),
  check('jobs_employment_type_check', sql`${t.employmentType} IN (${oneOf(EMPLOYMENT_TYPES)})`),
  check('jobs_department_check', sql`${t.department} IN (${oneOf(ALL_DEPARTMENTS)})`),
  check('jobs_experience_level_check', sql`${t.experienceLevel} IS NULL OR ${t.experienceLevel} IN (${oneOf(EXPERIENCE_LEVELS)})`),
  check('jobs_number_of_hires_check', sql`${t.numberOfHires} IS NULL OR ${t.numberOfHires} >= 1`),
]);

// ── Applications ─────────────────────────────────────────────────────────────
export const applications = pgTable('applications', {
  id: id(),
  jobId: uuid().notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  candidateId: uuid().references(() => users.id, { onDelete: 'set null' }),
  status: text({ enum: APPLICATION_STATUSES }).notNull().default('PENDING'),
  // Employer's private quick mark (✓ / ? / ✗). Never returned to candidates (see db/mappers.ts).
  interest: text({ enum: APPLICATION_INTERESTS }),
  // Candidate's answer when the job requires U.S. citizenship
  isUsCitizen: boolean(),
  coverLetter: text(),
  coverLetterFileUrl: text(),
  coverLetterPublicId: text(),
  coverLetterOriginalName: text(),
  coverLetterMimeType: text(),
  coverLetterSize: integer(),
  coverLetterExtension: text(),
  coverLetterTextExtractedAt: timestamp({ withTimezone: true }),
  coverLetterParsingStatus: text({ enum: FILE_PARSING_STATUSES }).notNull().default('NOT_PROVIDED'),
  coverLetterParsingError: text(),
  resumeFileUrl: text(),
  resumePublicId: text(),
  resumeOriginalName: text(),
  resumeMimeType: text(),
  resumeSize: integer(),
  resumeExtension: text(),
  resumeText: text(),
  resumeTextExtractedAt: timestamp({ withTimezone: true }),
  resumeParsingStatus: text({ enum: FILE_PARSING_STATUSES }).notNull().default('NOT_PROVIDED'),
  resumeParsingError: text(),
  aiMatchStatus: text({ enum: AI_MATCH_STATUSES }).notNull().default('NOT_STARTED'),
  aiEvaluationId: uuid(),
  aiOverallScore: integer(),
  aiRecommendation: text({ enum: AI_RECOMMENDATIONS }),
  aiEvaluatedAt: timestamp({ withTimezone: true }),
  aiError: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('applications_job_candidate_unique').on(t.jobId, t.candidateId),
  index('applications_candidate_created_idx').on(t.candidateId, t.createdAt.desc()),
  index('applications_job_created_idx').on(t.jobId, t.createdAt.desc()),
  index('applications_job_ai_score_idx').on(t.jobId, t.aiOverallScore.desc()),
  index('applications_ai_status_idx').on(t.aiMatchStatus),
  check('applications_status_check', sql`${t.status} IN (${oneOf(APPLICATION_STATUSES)})`),
  check('applications_interest_check', sql`${t.interest} IS NULL OR ${t.interest} IN (${oneOf(APPLICATION_INTERESTS)})`),
  check('applications_ai_score_check', sql`${t.aiOverallScore} IS NULL OR ${t.aiOverallScore} BETWEEN 0 AND 100`),
]);

// ── Auth ─────────────────────────────────────────────────────────────────────
export const otpCodes = pgTable('otp_codes', {
  id: id(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: text({ enum: OTP_TYPES }).notNull(),
  codeHash: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  usedAt: timestamp({ withTimezone: true }),
  attemptCount: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('otp_codes_user_type_idx').on(t.userId, t.type),
  index('otp_codes_expires_idx').on(t.expiresAt),
  check('otp_codes_type_check', sql`${t.type} IN (${oneOf(OTP_TYPES)})`),
]);

export const refreshTokens = pgTable('refresh_tokens', {
  id: id(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  revokedAt: timestamp({ withTimezone: true }),
  userAgent: text(),
  ipAddress: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('refresh_tokens_user_idx').on(t.userId),
  index('refresh_tokens_hash_idx').on(t.tokenHash),
  index('refresh_tokens_expires_idx').on(t.expiresAt),
]);

// ── Bookmarks (saved jobs) ───────────────────────────────────────────────────
export const bookmarks = pgTable('bookmarks', {
  id: id(),
  candidateId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  jobId: uuid().notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('bookmarks_candidate_job_unique').on(t.candidateId, t.jobId),
  index('bookmarks_candidate_created_idx').on(t.candidateId, t.createdAt.desc()),
]);

// ── Recruiter invitations ────────────────────────────────────────────────────
// Only a SHA-256 hash of the token is stored (docs/employer-invitations.md)
export const employerInvitations = pgTable('employer_invitations', {
  id: id(),
  email: text().notNull(),
  firstName: text(),
  lastName: text(),
  tokenHash: text().notNull().unique(),
  invitedBy: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  acceptedAt: timestamp({ withTimezone: true }),
  acceptedUserId: uuid().references(() => users.id, { onDelete: 'set null' }),
  revokedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('employer_invitations_email_idx').on(t.email),
]);

// ── AI match evaluations ─────────────────────────────────────────────────────
export type AiScoreBreakdownJson = {
  skills: number; experience: number; education: number; seniority: number;
  locationFit: number; resumeQuality: number; coverLetterAlignment: number;
};
export type AiEvidenceJson = {
  criterion: string;
  matchLevel: 'STRONG' | 'MODERATE' | 'WEAK' | 'MISSING';
  evidence: string;
  source: 'RESUME' | 'COVER_LETTER' | 'PROFILE' | 'JOB_DESCRIPTION' | 'INFERRED';
};
export type AiJobSnapshotJson = {
  title: string; description: string; requirements?: string; skills: string[];
  location?: string; employmentType?: string; department?: string;
};

export const aiMatchEvaluations = pgTable('ai_match_evaluations', {
  id: id(),
  applicationId: uuid().notNull().references(() => applications.id, { onDelete: 'cascade' }).unique(),
  candidateId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  jobId: uuid().notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  overallScore: integer().notNull(),
  recommendation: text({ enum: AI_RECOMMENDATIONS }).notNull(),
  confidenceScore: integer().notNull(),
  confidenceLevel: text({ enum: AI_CONFIDENCE_LEVELS }).notNull(),
  confidenceReason: text().notNull(),
  scoreBreakdown: jsonb().$type<AiScoreBreakdownJson>().notNull(),
  matchedSkills: textArray(),
  missingSkills: textArray(),
  requiredSkillsMatched: textArray(),
  requiredSkillsMissing: textArray(),
  preferredSkillsMatched: textArray(),
  preferredSkillsMissing: textArray(),
  strengths: textArray(),
  concerns: textArray(),
  evidence: jsonb().$type<AiEvidenceJson[]>().notNull().default([]),
  recruiterSummary: text().notNull(),
  detailedRecruiterAnalysis: text().notNull(),
  candidateMessage: text().notNull(),
  jobSnapshot: jsonb().$type<AiJobSnapshotJson>().notNull(),
  resumeTextHash: text().notNull(),
  coverLetterHash: text(),
  jobContentHash: text().notNull(),
  aiModel: text().notNull(),
  promptVersion: text().notNull(),
  rawResponse: jsonb(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('ai_match_job_score_idx').on(t.jobId, t.overallScore.desc()),
  index('ai_match_candidate_created_idx').on(t.candidateId, t.createdAt.desc()),
  index('ai_match_job_hash_idx').on(t.jobId, t.jobContentHash),
  check('ai_match_overall_score_check', sql`${t.overallScore} BETWEEN 0 AND 100`),
  check('ai_match_confidence_score_check', sql`${t.confidenceScore} BETWEEN 0 AND 100`),
]);

export type UserRow = typeof users.$inferSelect;
export type CandidateProfileRow = typeof candidateProfiles.$inferSelect;
export type EmployerProfileRow = typeof employerProfiles.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type ApplicationRow = typeof applications.$inferSelect;
export type OtpCodeRow = typeof otpCodes.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type BookmarkRow = typeof bookmarks.$inferSelect;
export type EmployerInvitationRow = typeof employerInvitations.$inferSelect;
export type AiMatchEvaluationRow = typeof aiMatchEvaluations.$inferSelect;
