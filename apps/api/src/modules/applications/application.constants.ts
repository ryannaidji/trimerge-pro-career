// Application stages, in hiring-pipeline order (employer portal phase 3 added INTERVIEWING).
// Author: Ryan Naidji
export const APPLICATION_STATUSES = ['PENDING', 'REVIEWED', 'SHORTLISTED', 'INTERVIEWING', 'REJECTED', 'HIRED'] as const;
export type ApplicationStatusValue = (typeof APPLICATION_STATUSES)[number];

// Readable names used in emails to candidates
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatusValue, string> = {
  PENDING: 'Submitted',
  REVIEWED: 'Under review',
  SHORTLISTED: 'Shortlisted',
  INTERVIEWING: 'Interviewing',
  REJECTED: 'Not selected',
  HIRED: 'Hired',
};

// Employer's private quick mark on an application (Indeed "Interest": ✓ / ? / ✗). Never shown to candidates.
export const APPLICATION_INTERESTS = ['YES', 'MAYBE', 'NO'] as const;
export type ApplicationInterest = (typeof APPLICATION_INTERESTS)[number];
