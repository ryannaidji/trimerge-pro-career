import type { OtpCodeRow, RefreshTokenRow } from '../../db/schema';

export type OtpCodeType = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

// Rows of the otp_codes and refresh_tokens tables (PostgreSQL)
export type OtpCode = OtpCodeRow;
export type RefreshToken = RefreshTokenRow;
