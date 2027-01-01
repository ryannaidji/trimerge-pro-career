import { z } from 'zod';
import { APPLICATION_STATUSES } from '../applications/application.constants';

export const employerApplicantsQuerySchema = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  jobId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type EmployerApplicantsQueryInput = z.infer<typeof employerApplicantsQuerySchema>;