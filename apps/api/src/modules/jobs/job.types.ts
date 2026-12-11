import type { JobApplicationSettingsJson, JobRow } from '../../db/schema';
import type { EmploymentType } from './job.constants';
import type { JobDepartment } from './departments';

export type { EmploymentType, JobDepartment };

export type JobStatus = JobRow['status'];
export type JobApplicationSettings = JobApplicationSettingsJson;

// A job as stored in PostgreSQL (db/schema.ts). `tags` are private to the employer.
export type Job = JobRow;
export type JobDocument = JobRow;
