// Application types. The table is defined in db/schema.ts; rows replace the old Mongoose documents.
import type { ApplicationRow } from '../../db/schema';
import type { ApplicationStatusValue } from './application.constants';

export type ApplicationStatus = ApplicationStatusValue;

export type AiMatchStatus = ApplicationRow['aiMatchStatus'];

export type FileParsingStatus = ApplicationRow['resumeParsingStatus'];

export type Application = ApplicationRow;

// Kept for existing imports: an application is now a database row
export type ApplicationDocument = ApplicationRow;
