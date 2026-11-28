import { z } from 'zod';

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  firstName: z.string().trim().max(60).optional(),
  lastName: z.string().trim().max(60).optional(),
});

// Same password rules as public sign-up (at least 12 characters)
export const acceptInvitationSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
    fullName: z.string().trim().min(2).max(120),
    password: z.string().min(12),
    confirmPassword: z.string().min(12),
    agreeToTerms: z.boolean(),
  })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })
  .refine((d) => d.agreeToTerms === true, { message: 'You must agree to the Terms of Service and Privacy Policy', path: ['agreeToTerms'] });

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
