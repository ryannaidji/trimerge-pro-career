import { ALL_DEPARTMENTS } from './departments';
import { Schema, model } from 'mongoose';
import { JobDocument } from './job.types';
import {
  APPLICATION_METHODS, EMPLOYMENT_TYPES, HIRING_TIMEFRAMES, LOCATION_TYPES,
  PAY_DISPLAYS, PAY_RATES, RESUME_REQUIREMENTS,
} from './job.constants';

const jobSchema = new Schema<JobDocument>(
  {
    employerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    requirements: { type: String, trim: true },
    location: { type: String, trim: true },
    employmentType: {
      type: String,
      enum: [...EMPLOYMENT_TYPES],
      required: true,
    },
    department: {
      type: String,
      enum: [...ALL_DEPARTMENTS],
      required: true,
      index: true,
    },
    salaryMin: { type: Number },
    salaryMax: { type: Number },
    currency: { type: String, trim: true, default: 'USD' },
    // Job-post wizard fields
    locationType: { type: String, enum: [...LOCATION_TYPES] },
    residencyRequired: { type: Boolean, default: false },
    usCitizenRequired: { type: Boolean, default: false },
    numberOfHires: { type: Number, min: 1 },
    hiringTimeframe: { type: String, enum: [...HIRING_TIMEFRAMES] },
    payDisplay: { type: String, enum: [...PAY_DISPLAYS] },
    payRate: { type: String, enum: [...PAY_RATES] },
    benefits: { type: [String], default: [] },
    screeningQuestions: { type: [String], default: [] },
    applicationSettings: {
      method: { type: String, enum: [...APPLICATION_METHODS], default: 'PLATFORM' },
      email: { type: String, trim: true },
      resume: { type: String, enum: [...RESUME_REQUIREMENTS], default: 'OPTIONAL' },
      updatesEmail: { type: String, trim: true },
      accommodationsContact: { type: String, trim: true },
      fairChance: { type: Boolean, default: false },
      backgroundCheck: { type: Boolean, default: false },
    },
    skills: { type: [String], default: [] },
    // Private labels the employer uses to group jobs. Not loaded by default (select: false) so public,
    // candidate and admin responses never include them; employer queries ask for '+tags'.
    tags: { type: [String], default: [], select: false },
    status: {
      type: String,
      enum: ['OPEN', 'CLOSED', 'DRAFT'],
      default: 'OPEN',
    },
  },
  { timestamps: true }
);

jobSchema.index({ employerId: 1, createdAt: -1 });
jobSchema.index({ employerId: 1, tags: 1 });
jobSchema.index({ status: 1, employmentType: 1, department: 1, createdAt: -1 });

export const JobModel = model<JobDocument>('Job', jobSchema);