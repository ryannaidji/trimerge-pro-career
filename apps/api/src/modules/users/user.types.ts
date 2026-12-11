import type { UserRow } from '../../db/schema';
import type { UserProfileJson, UserWithProfile } from '../../db/mappers';

export type AccountType = 'EMPLOYER' | 'TALENT' | 'ADMIN';
export type UserStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED';

// The nested profile object the API returns (stored as flat columns on users)
export type UserProfile = UserProfileJson;

// A users row, and the API shape with the nested profile (db/mappers.ts toUser)
export type User = UserRow;
export type UserWithNestedProfile = UserWithProfile;
