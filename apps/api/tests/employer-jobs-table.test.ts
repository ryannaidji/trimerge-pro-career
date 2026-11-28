// Employer portal jobs table (phase 2): query parsing and tag normalisation. Author: Ryan Naidji
import { myJobsQuerySchema, renameTagSchema, updateJobSchema } from '../src/modules/jobs/job.schemas';
import { normalizeTags } from '../src/modules/jobs/job.service';

describe('my-jobs query', () => {
  it('uses defaults', () => {
    expect(myJobsQuerySchema.parse({})).toMatchObject({ page: 1, limit: 20, sort: 'newest' });
  });

  it('accepts a comma-separated status list in any case', () => {
    expect(myJobsQuerySchema.parse({ status: 'open, draft,OPEN' }).status).toEqual(['OPEN', 'DRAFT']);
  });

  it('rejects unknown statuses, sorts and oversized pages', () => {
    expect(myJobsQuerySchema.safeParse({ status: 'OPEN,ARCHIVED' }).success).toBe(false);
    expect(myJobsQuerySchema.safeParse({ sort: 'salary' }).success).toBe(false);
    expect(myJobsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('job tags', () => {
  it('merges duplicates without case and trims spaces', () => {
    expect(normalizeTags(['Federal', ' federal ', 'Q4  Hiring', ''])).toEqual(['Federal', 'Q4 Hiring']);
  });

  it('limits tag length and count', () => {
    expect(updateJobSchema.safeParse({ tags: ['x'.repeat(41)] }).success).toBe(false);
    expect(updateJobSchema.safeParse({ tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }).success).toBe(false);
    expect(renameTagSchema.safeParse({ name: '  ' }).success).toBe(false);
  });
});
