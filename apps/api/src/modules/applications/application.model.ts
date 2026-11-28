import { Schema, model } from 'mongoose';
import { ApplicationDocument } from './application.types';
import { APPLICATION_INTERESTS, APPLICATION_STATUSES } from './application.constants';

const applicationSchema = new Schema<ApplicationDocument>(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    candidateId: { type: Schema.Types.ObjectId, ref: 'User', required: false, index: true },

    status: {
      type: String,
      enum: [...APPLICATION_STATUSES],
      default: 'PENDING',
    },

    // Employer's private quick mark (✓ / ? / ✗). select: false so candidate responses never include it;
    // employer queries ask for '+interest'.
    interest: { type: String, enum: [...APPLICATION_INTERESTS], select: false },

    // Candidate's answer when the job requires U.S. citizenship
    isUsCitizen: { type: Boolean },

    // Optional text cover letter
    coverLetter: { type: String, trim: true },

    // Cover letter file metadata
    coverLetterFileUrl: { type: String, trim: true },
    coverLetterPublicId: { type: String, trim: true },
    coverLetterOriginalName: { type: String, trim: true },
    coverLetterMimeType: { type: String, trim: true },
    coverLetterSize: { type: Number },
    coverLetterExtension: { type: String, trim: true },
    coverLetterTextExtractedAt: { type: Date },
    coverLetterParsingStatus: {
      type: String,
      enum: ['NOT_PROVIDED', 'SUCCESS', 'FAILED'],
      default: 'NOT_PROVIDED',
    },
    coverLetterParsingError: { type: String, trim: true },

    // Resume file metadata
    resumeFileUrl: { type: String, trim: true },
    resumePublicId: { type: String, trim: true },
    resumeOriginalName: { type: String, trim: true },
    resumeMimeType: { type: String, trim: true },
    resumeSize: { type: Number },
    resumeExtension: { type: String, trim: true },
    resumeTextExtractedAt: { type: Date },
    resumeParsingStatus: {
      type: String,
      enum: ['NOT_PROVIDED', 'SUCCESS', 'FAILED'],
      default: 'NOT_PROVIDED',
    },
    resumeParsingError: { type: String, trim: true },

    aiMatchStatus: {
      type: String,
      enum: ['NOT_STARTED', 'PENDING', 'COMPLETED', 'FAILED', 'SKIPPED'],
      default: 'NOT_STARTED',
      index: true,
    },
    aiEvaluationId: {
      type: Schema.Types.ObjectId,
      ref: 'AiMatchEvaluation',
    },
    aiOverallScore: {
      type: Number,
      min: 0,
      max: 100,
    },
    aiRecommendation: {
      type: String,
      enum: ['STRONG_MATCH', 'GOOD_MATCH', 'PARTIAL_MATCH', 'LOW_MATCH'],
    },
    aiEvaluatedAt: { type: Date },
    aiError: { type: String, trim: true },
  },
  { timestamps: true }
);

applicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });
applicationSchema.index({ candidateId: 1, createdAt: -1 });
applicationSchema.index({ jobId: 1, createdAt: -1 });
applicationSchema.index({ jobId: 1, aiOverallScore: -1 });

export const ApplicationModel = model<ApplicationDocument>(
  'Application',
  applicationSchema
);