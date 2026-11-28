// Employer (TriMerge recruiter) invitations. Employer accounts cannot be created by public sign-up:
// an admin invites an email address and the person sets their name and password from the link.
// Only a SHA-256 hash of the token is stored. Author: Ryan Naidji
import { Schema, model, Types, Document } from 'mongoose';

export interface EmployerInvitationDocument extends Document {
  _id: Types.ObjectId;
  email: string;
  firstName?: string;
  lastName?: string;
  tokenHash: string;
  invitedBy: Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date;
  acceptedUserId?: Types.ObjectId;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<EmployerInvitationDocument>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    firstName: { type: String, trim: true },
    lastName: { type: String, trim: true },
    tokenHash: { type: String, required: true, unique: true },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    acceptedUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

export const EmployerInvitationModel = model<EmployerInvitationDocument>('EmployerInvitation', invitationSchema);
