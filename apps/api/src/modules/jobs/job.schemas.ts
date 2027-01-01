import { ALL_DEPARTMENTS } from './departments';
import { z } from 'zod';

import {
  APPLICATION_METHODS, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, HIRING_TIMEFRAMES, LOCATION_TYPES,
  PAY_DISPLAYS, PAY_RATES, RESUME_REQUIREMENTS,
} from './job.constants';

const departmentEnum = z.enum(ALL_DEPARTMENTS);

// Employer tags: short private labels, compared without case
export const tagName = z.string().trim().min(1).max(40);
const employmentTypeEnum = z.enum(EMPLOYMENT_TYPES);

const applicationSettingsSchema = z.object({
  method: z.enum(APPLICATION_METHODS).default('PLATFORM'),
  email: z.string().trim().email().optional().or(z.literal('')),
  resume: z.enum(RESUME_REQUIREMENTS).default('OPTIONAL'),
  updatesEmail: z.string().trim().email().optional().or(z.literal('')),
  accommodationsContact: z.string().trim().max(300).optional(),
  fairChance: z.boolean().default(false),
  backgroundCheck: z.boolean().default(false),
}).refine((s) => s.method !== 'EMAIL' || !!s.email, {
  message: 'An application email is required when applications are received by email',
  path: ['email'],
});

// Fields added by the job-post wizard; all optional so older clients keep working.
const wizardFields = {
  locationType: z.enum(LOCATION_TYPES).optional(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable().optional(),
  residencyRequired: z.boolean().optional(),
  usCitizenRequired: z.boolean().optional(),
  numberOfHires: z.number().int().min(1).max(1000).optional(),
  hiringTimeframe: z.enum(HIRING_TIMEFRAMES).optional(),
  payDisplay: z.enum(PAY_DISPLAYS).optional(),
  payRate: z.enum(PAY_RATES).optional(),
  benefits: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  screeningQuestions: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  applicationSettings: applicationSettingsSchema.optional(),
  tags: z.array(tagName).max(20).optional(),
};

export const createJobSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  requirements: z.string().trim().optional(),
  location: z.string().trim().optional(),
  employmentType: employmentTypeEnum,
  department: departmentEnum,
  salaryMin: z.number().nonnegative().optional(),
  salaryMax: z.number().nonnegative().optional(),
  currency: z.string().trim().optional(),
  skills: z.array(z.string().trim()).default([]),
  status: z.enum(['OPEN', 'CLOSED', 'DRAFT']).optional(),
  ...wizardFields,
});

export const updateJobSchema = z.object({
  title: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  requirements: z.string().trim().optional(),
  location: z.string().trim().optional(),
  employmentType: employmentTypeEnum.optional(),
  department: departmentEnum.optional(),
  salaryMin: z.number().nonnegative().optional(),
  salaryMax: z.number().nonnegative().optional(),
  currency: z.string().trim().optional(),
  skills: z.array(z.string().trim()).optional(),
  status: z.enum(['OPEN', 'CLOSED', 'DRAFT']).optional(),
  ...wizardFields,
});

export const listJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['OPEN', 'CLOSED', 'DRAFT']).optional(),
  employmentType: employmentTypeEnum.optional(),
  department: departmentEnum.optional(),
  location: z.string().trim().optional(),
  search: z.string().trim().optional(),
  // Browse jobs filters (docs/job-search-filters.md)
  radius: z.coerce.number().int().min(0).max(200).optional(), // miles around `location`; 0 = that city only
  payMin: z.coerce.number().int().min(0).max(10_000_000).optional(), // yearly pay, hourly pay counts 2,080 hours
  experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
  postedWithin: z.coerce.number().int().min(1).max(365).optional(), // days
  sort: z.enum(['relevance', 'date']).optional(), // relevance by default
});

// GET /jobs/employer/my-jobs (employer portal jobs table)
const JOB_STATUSES = ['OPEN', 'CLOSED', 'DRAFT'] as const;
export const myJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  // One status or a comma-separated list, e.g. "OPEN,DRAFT"
  status: z.string().trim().optional().transform((v, ctx) => {
    if (!v) return undefined;
    const list = [...new Set(v.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))];
    const bad = list.filter((s) => !(JOB_STATUSES as readonly string[]).includes(s));
    if (bad.length) { ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Unknown status: ${bad.join(', ')}` }); return z.NEVER; }
    return list as (typeof JOB_STATUSES)[number][];
  }),
  search: z.string().trim().max(100).optional(),
  location: z.string().trim().max(100).optional(),
  tag: tagName.optional(),
  sort: z.enum(['newest', 'oldest', 'title']).default('newest'),
});

export const renameTagSchema = z.object({ name: tagName });

export type MyJobsQuery = z.infer<typeof myJobsQuerySchema>;
export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;