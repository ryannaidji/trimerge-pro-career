// Turns database rows into the JSON shapes the web app already uses, so the frontend did not change
// with the move from MongoDB: every record keeps both `id` and `_id`, users keep a nested `profile`,
// and private fields (job tags, the employer's interest mark) are removed where they must not leak.
// Author: Ryan Naidji
import type { ApplicationRow, JobRow, UserRow } from './schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Replaces mongoose isValidObjectId: ids are UUIDs now. Invalid ids mean "not found" (404), never a 500.
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

// Adds the legacy `_id` next to `id`
export function withId<T extends { id: string }>(row: T): T & { _id: string } {
  return { ...row, _id: row.id };
}

export type UserProfileJson = {
  firstName: string;
  lastName: string;
  phone?: string;
  companyName?: string;
  avatarUrl?: string;
};

export type UserWithProfile = Omit<UserRow, 'firstName' | 'lastName' | 'phone' | 'companyName' | 'avatarUrl'> & {
  _id: string;
  profile: UserProfileJson;
};

// User row -> { ...user, profile: { firstName, ... } } (the shape the Mongoose model had)
export function toUser(row: UserRow): UserWithProfile {
  const { firstName, lastName, phone, companyName, avatarUrl, ...rest } = row;
  return {
    ...rest,
    _id: row.id,
    profile: {
      firstName,
      lastName,
      ...(phone ? { phone } : {}),
      ...(companyName ? { companyName } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    },
  };
}

// Profile object -> user columns (for inserts and updates)
export function profileColumns(profile: Partial<UserProfileJson>) {
  const out: Partial<Pick<UserRow, 'firstName' | 'lastName' | 'phone' | 'companyName' | 'avatarUrl'>> = {};
  if (profile.firstName !== undefined) out.firstName = profile.firstName;
  if (profile.lastName !== undefined) out.lastName = profile.lastName;
  if (profile.phone !== undefined) out.phone = profile.phone;
  if (profile.companyName !== undefined) out.companyName = profile.companyName;
  if (profile.avatarUrl !== undefined) out.avatarUrl = profile.avatarUrl;
  return out;
}

// Job for candidates, visitors and admins: without the employer's private tags
export function publicJob(row: JobRow) {
  const { tags: _tags, ...rest } = row;
  return rest;
}

// Application for the candidate: without the employer's private interest mark
export function candidateApplication(row: ApplicationRow) {
  const { interest: _interest, ...rest } = row;
  return rest;
}

// Escapes % and _ for ILIKE patterns built from user input
export function likePattern(value: string) {
  return `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
