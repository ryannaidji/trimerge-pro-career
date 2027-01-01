import { z } from 'zod';
import {
  AVAILABILITY_OPTIONS, DESIRED_JOB_TYPES, EDUCATION_LEVELS, PAY_PERIODS, SECURITY_CLEARANCES, WORK_SCHEDULES, WORK_SETTINGS,
} from './candidate.constants';
import { JOB_DEPARTMENTS } from '../jobs/departments';

// Form text: trimmed, and an empty value clears the field (null) instead of failing validation
const clearableText = (max: number) =>
  z.string().trim().max(max).transform((v) => v || null).nullable().optional();
const clearableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.literal('').transform(() => null).or(z.enum(values)).nullable().optional();

/** Onboarding fields (Indeed-style onboarding), also editable on "My profile". */
export const candidateOnboardingFields = {
  phoneNumber: clearableText(40),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Use a two-letter country code').nullable().optional(),
  city: clearableText(120),
  state: clearableText(120),
  postalCode: clearableText(20),
  willingToRelocate: z.boolean().optional(),
  jobTitleOrDesiredRole: clearableText(120),
  desiredJobTypes: z.array(z.enum(DESIRED_JOB_TYPES)).max(DESIRED_JOB_TYPES.length).optional(),
  desiredWorkSettings: z.array(z.enum(WORK_SETTINGS)).max(WORK_SETTINGS.length).optional(),
  desiredPayMin: z.number().int().min(0).max(10_000_000).nullable().optional(),
  desiredPayPeriod: clearableEnum(PAY_PERIODS),
  availability: clearableEnum(AVAILABILITY_OPTIONS),
  workAuthorized: z.boolean().nullable().optional(),
  requiresSponsorship: z.boolean().nullable().optional(),
  securityClearance: clearableEnum(SECURITY_CLEARANCES),
  yearsOfExperience: clearableText(20),
  recentJobTitle: clearableText(120),
  recentEmployer: clearableText(120),
  educationLevel: clearableEnum(EDUCATION_LEVELS),
  skills: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  professionalSummary: clearableText(800),
  linkedinUrl: z.literal('').transform(() => null).or(z.string().trim().url()).nullable().optional(),
};

const month = z.literal('').transform(() => null).or(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM')).nullable().optional();

/** One entry of the work history (Profile > Experience). */
export const experienceSchema = z.object({
  title: z.string().trim().min(1, 'Job title is required').max(120),
  employer: clearableText(120),
  location: clearableText(120),
  startDate: month,
  endDate: month,
  current: z.boolean().optional(),
  description: clearableText(2000),
}).refine((e) => !e.startDate || !e.endDate || e.current || e.startDate <= e.endDate, { message: 'The end date is before the start date', path: ['endDate'] });

/** Fields only the Profile page sends (docs/simplified-candidate-pages.md). */
export const candidateProfilePageFields = {
  // Saved on the user account (users.first_name / last_name)
  firstName: z.string().trim().min(1, 'First name is required').max(80).optional(),
  lastName: z.string().trim().min(1, 'Last name is required').max(80).optional(),
  headline: clearableText(120),
  phoneVisible: z.boolean().optional(),
  // Personal website (Profile > Contact); an empty value clears it
  portfolioUrl: z.literal('').transform(() => null).or(z.string().trim().url()).nullable().optional(),
  desiredJobTitles: z.array(z.string().trim().min(1).max(120)).max(10).optional(),
  workSchedules: z.array(z.enum(WORK_SCHEDULES)).max(WORK_SCHEDULES.length).optional(),
  workAreas: z.array(z.enum(JOB_DEPARTMENTS)).max(JOB_DEPARTMENTS.length).optional(),
  experiences: z.array(experienceSchema).max(30).optional(),
};

export const createCandidateProfileSchema = z.object({
  headline: z.string().trim().optional(),
  skills: z.array(z.string().trim()).default([]),
  experienceLevel: z.string().trim().optional(),
  location: z.string().trim().optional(),
  bio: z.string().trim().optional(),
  resumeUrl: z.string().url().optional(),
  portfolioUrl: z.string().url().optional(),
  linkedinUrl: z.string().url().optional(),
  githubUrl: z.string().url().optional(),
  phoneNumber: z.string().trim().optional(),
  jobTitleOrDesiredRole: z.string().trim().optional(),
  yearsOfExperience: z.string().trim().optional(),
  professionalSummary: z.string().trim().optional(),
});

export const updateCandidateProfileSchema = z.object({
  headline: z.string().trim().optional(),
  skills: z.array(z.string().trim()).optional(),
  experienceLevel: z.string().trim().optional(),
  location: z.string().trim().optional(),
  bio: z.string().trim().optional(),
  resumeUrl: z.string().url().optional(),
  portfolioUrl: z.string().url().optional(),
  linkedinUrl: z.string().url().optional(),
  githubUrl: z.string().url().optional(),
  phoneNumber: z.string().trim().optional(),
  jobTitleOrDesiredRole: z.string().trim().optional(),
  yearsOfExperience: z.string().trim().optional(),
  professionalSummary: z.string().trim().optional(),
  searchable: z.boolean().optional(),
  // The onboarding fields override the looser definitions above (same names, stricter rules)
}).extend(candidateOnboardingFields).extend(candidateProfilePageFields);

export type CreateCandidateProfileInput = z.infer<typeof createCandidateProfileSchema>;
export type UpdateCandidateProfileInput = z.infer<typeof updateCandidateProfileSchema>;