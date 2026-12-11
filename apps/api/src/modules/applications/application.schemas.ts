import { z } from 'zod';
import { APPLICATION_INTERESTS, APPLICATION_STATUSES } from './application.constants';

export const createApplicationSchema = z.object({
  jobId: z.string().min(1),
  coverLetter: z.string().trim().optional(),
  // Sent as multipart form data, so booleans arrive as 'true' / 'false'.
  isUsCitizen: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

export const updateApplicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
});

// Employer portal "Candidates" (phase 3)
// Record ids are UUIDs (PostgreSQL)
const objectId = z.string().trim().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid id');

export const employerPipelineQuerySchema = z.object({
  jobId: objectId.optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  interest: z.enum([...APPLICATION_INTERESTS, 'NONE']).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest', 'ai']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const findCandidatesQuerySchema = z.object({ jobId: objectId });

// AI ranking of a job's applicants (Gerri request #2)
export const aiRankingQuerySchema = z.object({
  jobId: objectId,
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
export const startAiRankingSchema = z.object({ jobId: objectId });

// null clears the mark
export const updateApplicationInterestSchema = z.object({
  interest: z.enum(APPLICATION_INTERESTS).nullable(),
});

export type EmployerPipelineQuery = z.infer<typeof employerPipelineQuerySchema>;
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;