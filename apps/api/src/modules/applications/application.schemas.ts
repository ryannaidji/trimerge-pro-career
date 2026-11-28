import { z } from 'zod';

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
  status: z.enum(['PENDING', 'REVIEWED', 'SHORTLISTED', 'REJECTED', 'HIRED']),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;