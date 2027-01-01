import type { AiMatchEvaluationRow } from '../../db/schema';

export type AiRecommendation =
  | 'STRONG_MATCH'
  | 'GOOD_MATCH'
  | 'PARTIAL_MATCH'
  | 'LOW_MATCH';

export type AiConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type EvidenceSource =
  | 'RESUME'
  | 'COVER_LETTER'
  | 'PROFILE'
  | 'JOB_DESCRIPTION'
  | 'INFERRED';

export type EvidenceMatchLevel =
  | 'STRONG'
  | 'MODERATE'
  | 'WEAK'
  | 'MISSING';

export interface AiScoreBreakdown {
  skills: number;
  experience: number;
  education: number;
  seniority: number;
  locationFit: number;
  resumeQuality: number;
  coverLetterAlignment: number;
}

export interface AiEvidenceItem {
  criterion: string;
  matchLevel: EvidenceMatchLevel;
  evidence: string;
  source: EvidenceSource;
}

export interface AiJobSnapshot {
  title: string;
  description: string;
  requirements?: string;
  skills: string[];
  location?: string;
  employmentType?: string;
  department?: string;
}

// An evaluation is now a database row (db/schema.ts)
export type AiMatchEvaluation = AiMatchEvaluationRow;
export type AiMatchEvaluationDocument = AiMatchEvaluationRow;
