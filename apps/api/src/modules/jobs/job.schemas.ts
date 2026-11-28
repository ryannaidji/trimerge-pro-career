import { ALL_DEPARTMENTS } from './departments';
import { z } from 'zod';

import {
  APPLICATION_METHODS, EMPLOYMENT_TYPES, HIRING_TIMEFRAMES, LOCATION_TYPES,
  PAY_DISPLAYS, PAY_RATES, RESUME_REQUIREMENTS,
} from './job.constants';

const departmentEnum = z.enum(ALL_DEPARTMENTS);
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
  residencyRequired: z.boolean().optional(),
  usCitizenRequired: z.boolean().optional(),
  numberOfHires: z.number().int().min(1).max(1000).optional(),
  hiringTimeframe: z.enum(HIRING_TIMEFRAMES).optional(),
  payDisplay: z.enum(PAY_DISPLAYS).optional(),
  payRate: z.enum(PAY_RATES).optional(),
  benefits: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  screeningQuestions: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  applicationSettings: applicationSettingsSchema.optional(),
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
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;