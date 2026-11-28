# Employer accounts by invitation

**Author:** Ryan Naidji
**Date:** 2026-11-28

TriMergePRO Careers is TriMerge's own recruiting site: every employer account is a TriMerge recruiter, and there are no company details (TriMerge is the only company). Public sign-up is for candidates only.

## Flow

1. **Admin invites.** In `/admin`, the "Recruiter invitations" tab takes an email (plus optional first and last name). The API emails a link and also returns it to the admin, so the link can be shared another way. This matters locally, where emails only appear in the API logs (`MAIL_DRIVER=console`).
2. **Recruiter accepts.** The link opens `/accept-invite?token=…`, which shows the invited email. The recruiter enters their full name, a password (at least 12 characters) and accepts the terms.
3. **Account ready.** The account is created active and verified (the link proves the email address), with `onboardingCompleted: true`, and the recruiter is signed in and taken to `/employer`.

## Rules

- **Validity:** links are valid 7 days and work once. Sending a new invitation to the same email revokes the pending one. Admins can revoke a pending invitation.
- **Token storage:** only a SHA-256 hash of the token is stored (`EmployerInvitation.tokenHash`).
- **Rate limits:** the lookup and accept endpoints share the login limit (10 attempts per 15 minutes). They are counted per IP and invitation, not per IP only, so recruiters behind the same office network do not share one budget.
- **Blocked sign-up:** public employer sign-up is refused with 403 on both `POST /api/v1/onboarding/register` (`role: "Recruiter"`) and `POST /api/v1/auth/register` (`accountType: "EMPLOYER"`).
- **Removed:** the recruiter onboarding steps (`/recruiter-information/*` pages, `POST /onboarding/recruiter/step-2` and `step-3`), which asked for company details.
- **Public job postings:** they show "TriMerge" as the company name.

## API

| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/v1/invitations` | Admin | Invite `{ email, firstName?, lastName? }`; returns the invitation and `inviteUrl` |
| `GET /api/v1/invitations` | Admin | Latest 100 invitations with status `PENDING`, `ACCEPTED`, `EXPIRED` or `REVOKED` |
| `DELETE /api/v1/invitations/:id` | Admin | Revoke a pending invitation |
| `POST /api/v1/invitations/lookup` | Public | `{ token }` → invited email and name (404 unknown or revoked, 410 used or expired) |
| `POST /api/v1/invitations/accept` | Public | `{ token, fullName, password, confirmPassword, agreeToTerms }` → creates the account and returns tokens |

The token travels in the request body, not in the API URL, so it does not appear in API access logs.

Configuration: `WEB_APP_URL` (default `http://localhost:3000`) builds the link sent by email.

## Local demo and tests

- **Demo seed:** `scripts/seed-demo.mjs` invites the demo recruiter with the local admin account (create it first with `create-admin`).
- **Workflow checks:** `scripts/e2e-workflows.mjs` checks the whole flow, including the refused public sign-up, single use, and that recruiters cannot invite.
- **Browser tests:** they invite their employer through the API and test the admin tab and `/accept-invite` in the browser. They reuse one admin session for 10 minutes (cached in the OS temp folder), because admin logins are rate limited.

## Not changed yet

- **Employer profile API:** `/api/v1/employers` and the company logo upload still exist in the API, but nothing in the website uses them any more.
