// Allowed values for the candidate onboarding and profile fields (Indeed-style onboarding).
// Shared by the database schema and the Zod schemas so they never drift apart.
// Job types and pay periods reuse the job-post values so candidates and jobs can be compared directly.
// Author: Ryan Naidji
import { EMPLOYMENT_TYPES, PAY_RATES } from '../jobs/job.constants';

export const DESIRED_JOB_TYPES = EMPLOYMENT_TYPES;
// Subset of the job location types that makes sense as a candidate preference
export const WORK_SETTINGS = ['IN_PERSON', 'HYBRID', 'REMOTE'] as const;
export const PAY_PERIODS = PAY_RATES;
export const AVAILABILITY_OPTIONS = ['IMMEDIATELY', 'WITHIN_2_WEEKS', 'WITHIN_1_MONTH', 'MORE_THAN_1_MONTH'] as const;
export const SECURITY_CLEARANCES = ['NONE', 'PUBLIC_TRUST', 'SECRET', 'TOP_SECRET', 'TS_SCI'] as const;
// Profile > Preferences (Indeed-style): work schedule; work areas reuse the job sectors
export const WORK_SCHEDULES = ['MONDAY_TO_FRIDAY', 'WEEKENDS', 'DAY_SHIFT', 'NIGHT_SHIFT', 'OVERTIME', 'ON_CALL', 'FLEXIBLE'] as const;
export const EDUCATION_LEVELS = ['HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'OTHER'] as const;

// Onboarding steps, in order. `users.onboarding_step` holds the step the candidate resumes at.
export const CANDIDATE_ONBOARDING_STEPS = ['RESUME', 'CONTACT', 'PREFERENCES', 'EXPERIENCE', 'REVIEW'] as const;
export const CANDIDATE_ONBOARDING_LAST_STEP = CANDIDATE_ONBOARDING_STEPS.length;

export type WorkSetting = (typeof WORK_SETTINGS)[number];
export type Availability = (typeof AVAILABILITY_OPTIONS)[number];
export type SecurityClearance = (typeof SECURITY_CLEARANCES)[number];
export type EducationLevel = (typeof EDUCATION_LEVELS)[number];
