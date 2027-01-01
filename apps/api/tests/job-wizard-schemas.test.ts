// Validation for the job-post wizard fields and the U.S. citizenship answer on applications.
// Author: Ryan Naidji
import { createJobSchema, updateJobSchema } from '../src/modules/jobs/job.schemas';
import { createApplicationSchema } from '../src/modules/applications/application.schemas';

const base = {
  title: 'Program Analyst',
  description: 'Support federal program reporting.',
  employmentType: 'TEMPORARY',
  department: 'ENGINEERING',
};

describe('job-post wizard fields', () => {
  it('accepts a complete wizard payload', () => {
    const parsed = createJobSchema.parse({
      ...base,
      locationType: 'REMOTE',
      residencyRequired: true,
      usCitizenRequired: true,
      numberOfHires: 3,
      hiringTimeframe: '1_2_WEEKS',
      payDisplay: 'RANGE',
      payRate: 'HOUR',
      salaryMin: 28.44,
      salaryMax: 34.25,
      benefits: ['401(k)', 'Dental insurance'],
      screeningQuestions: ['workAuthUS'],
      applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: true, backgroundCheck: true },
    });
    expect(parsed.usCitizenRequired).toBe(true);
    expect(parsed.applicationSettings?.resume).toBe('REQUIRED');
  });

  it('keeps older payloads without wizard fields valid', () => {
    expect(createJobSchema.safeParse({ ...base, employmentType: 'FULL_TIME' }).success).toBe(true);
  });

  it.each([
    ['unknown location type', { locationType: 'MOON' }],
    ['zero hires', { numberOfHires: 0 }],
    ['unknown timeframe', { hiringTimeframe: 'TOMORROW' }],
    ['unknown pay rate', { payRate: 'PER_TASK' }],
  ])('rejects %s', (_label, extra) => {
    expect(createJobSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });

  it('requires an email when applications are received by email', () => {
    expect(updateJobSchema.safeParse({ applicationSettings: { method: 'EMAIL' } }).success).toBe(false);
    expect(updateJobSchema.safeParse({ applicationSettings: { method: 'EMAIL', email: 'hr@example.com' } }).success).toBe(true);
  });
});

describe('application citizenship answer', () => {
  it('converts multipart string values to booleans', () => {
    expect(createApplicationSchema.parse({ jobId: 'j1', isUsCitizen: 'true' }).isUsCitizen).toBe(true);
    expect(createApplicationSchema.parse({ jobId: 'j1', isUsCitizen: 'false' }).isUsCitizen).toBe(false);
    expect(createApplicationSchema.parse({ jobId: 'j1' }).isUsCitizen).toBeUndefined();
  });

  it('rejects other values', () => {
    expect(createApplicationSchema.safeParse({ jobId: 'j1', isUsCitizen: 'maybe' }).success).toBe(false);
  });
});
