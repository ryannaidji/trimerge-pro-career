import { Document, Types } from 'mongoose';

export type JobStatus = 'OPEN' | 'CLOSED' | 'DRAFT';
import type {
  ApplicationMethod, EmploymentType, HiringTimeframe, LocationType, PayDisplay, PayRate, ResumeRequirement,
} from './job.constants';
export type { EmploymentType };

export interface JobApplicationSettings {
  method: ApplicationMethod;
  email?: string;
  resume: ResumeRequirement;
  updatesEmail?: string;
  accommodationsContact?: string;
  fairChance: boolean;
  backgroundCheck: boolean;
}
import type { JobDepartment } from './departments';
export type { JobDepartment };

export interface Job {
  employerId: Types.ObjectId;
  title: string;
  description: string;
  requirements?: string;
  location?: string;
  employmentType: EmploymentType;
  department: JobDepartment;
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  locationType?: LocationType;
  residencyRequired?: boolean;
  usCitizenRequired?: boolean;
  numberOfHires?: number;
  hiringTimeframe?: HiringTimeframe;
  payDisplay?: PayDisplay;
  payRate?: PayRate;
  benefits?: string[];
  screeningQuestions?: string[];
  applicationSettings?: JobApplicationSettings;
  skills: string[];
  // Private labels the employer uses to group jobs (employer portal "Tags")
  tags?: string[];
  status: JobStatus;
}

export interface JobDocument extends Job, Document {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}