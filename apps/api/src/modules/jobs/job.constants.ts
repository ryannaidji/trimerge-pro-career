// Allowed values for the job-post wizard fields (Indeed-style flow).
// Shared by the Mongoose model and the Zod schemas so they never drift apart.
// Author: Ryan Naidji

export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERNSHIP'] as const;
export const LOCATION_TYPES = ['IN_PERSON', 'ON_THE_ROAD', 'REMOTE', 'HYBRID'] as const;
export const HIRING_TIMEFRAMES = ['1_3_DAYS', '3_7_DAYS', '1_2_WEEKS', '2_4_WEEKS', 'MORE_THAN_4_WEEKS'] as const;
export const PAY_DISPLAYS = ['RANGE', 'STARTING', 'MAXIMUM', 'EXACT'] as const;
export const PAY_RATES = ['HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR'] as const;
export const APPLICATION_METHODS = ['PLATFORM', 'EMAIL'] as const;
export const RESUME_REQUIREMENTS = ['REQUIRED', 'OPTIONAL'] as const;
// Experience the job asks for (Browse jobs filter, docs/job-search-filters.md)
export const EXPERIENCE_LEVELS = ['NO_EXPERIENCE', 'ENTRY', 'MID', 'SENIOR'] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type LocationType = (typeof LOCATION_TYPES)[number];
export type HiringTimeframe = (typeof HIRING_TIMEFRAMES)[number];
export type PayDisplay = (typeof PAY_DISPLAYS)[number];
export type PayRate = (typeof PAY_RATES)[number];
export type ApplicationMethod = (typeof APPLICATION_METHODS)[number];
export type ResumeRequirement = (typeof RESUME_REQUIREMENTS)[number];
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
