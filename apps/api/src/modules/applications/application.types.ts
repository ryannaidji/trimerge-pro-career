import { Document, Types } from 'mongoose';

import type { ApplicationInterest, ApplicationStatusValue } from './application.constants';

export type ApplicationStatus = ApplicationStatusValue;

export type AiMatchStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED';

export type FileParsingStatus =
  | 'NOT_PROVIDED'
  | 'SUCCESS'
  | 'FAILED';

export interface Application {
  jobId: Types.ObjectId;
  candidateId: Types.ObjectId;
  status: ApplicationStatus;
  interest?: ApplicationInterest;

  isUsCitizen?: boolean;

  // Cover letter
  coverLetter?: string;

  coverLetterFileUrl?: string;
  coverLetterPublicId?: string;
  coverLetterOriginalName?: string;
  coverLetterMimeType?: string;
  coverLetterSize?: number;
  coverLetterExtension?: string;
  coverLetterTextExtractedAt?: Date;
  coverLetterParsingStatus?: FileParsingStatus;
  coverLetterParsingError?: string;

  // Resume
  resumeFileUrl?: string;
  resumePublicId?: string;
  resumeOriginalName?: string;
  resumeMimeType?: string;
  resumeSize?: number;
  resumeExtension?: string;
  resumeText?: string;
  resumeTextExtractedAt?: Date;
  resumeParsingStatus?: FileParsingStatus;
  resumeParsingError?: string;

  // AI evaluation
  aiMatchStatus?: AiMatchStatus;
  aiEvaluationId?: Types.ObjectId;
  aiOverallScore?: number;
  aiRecommendation?: 'STRONG_MATCH' | 'GOOD_MATCH' | 'PARTIAL_MATCH' | 'LOW_MATCH';
  aiEvaluatedAt?: Date;
  aiError?: string;
}

export interface ApplicationDocument extends Application, Document {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}