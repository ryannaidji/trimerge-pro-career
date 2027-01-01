import type { CandidateProfileRow } from '../../db/schema';

export type ResumeParsingStatus = 'NOT_UPLOADED' | 'PENDING' | 'SUCCESS' | 'FAILED';

// A candidate_profiles row (PostgreSQL)
export type CandidateProfile = CandidateProfileRow;
