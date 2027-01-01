# Candidate onboarding (Indeed-style)

**Author:** Ryan Naidji
**Date:** 2026-12-15

After signing up and verifying their email, a candidate builds their profile in a five-step wizard, as on Indeed and other job sites. The resume comes first so it can fill in the rest.

## Flow

1. **Sign up** at `/join-now` (full name, email, password, terms), then enter the 6-digit code sent by email (`/email-sent`). Locally the code is in the API logs (`docker compose logs api`, `[email:console]`).
2. **Wizard** at `/personal-information` (candidates only):

| Step | Content | Required |
|---|---|---|
| 1. Resume | Drag and drop or choose a PDF / DOC / DOCX (5 MB). It is stored and read to pre-fill phone, city / state / ZIP, job title, years of experience, LinkedIn, skills and summary. "Continue without a resume" skips it. | No |
| 2. Contact & location | Country, city, state (US list) or region, ZIP / postal code, willing to relocate, phone with country code | City; state for the US |
| 3. Job preferences | Desired job title, job types, work setting (on-site / hybrid / remote), minimum pay and period, start date, US work authorization, sponsorship, security clearance | Desired job title |
| 4. Experience & skills | Most recent job title and employer, years of experience, education, skills (chips, plus suggestions from the resume), summary (800 characters), LinkedIn | No |
| 5. Review | Everything entered, with an Edit button per section; "Finish" | |

3. **Done:** Finish goes straight to Browse jobs (see `docs/simplified-candidate-pages.md`).

Each "Continue" saves the step, so nothing is lost. "Finish later" leaves the wizard; at the next login the candidate is sent back to it at the saved step (`users.onboarding_step`). Once finished, `/personal-information` redirects to `/profile`, where every field stays editable. The old `/personal-information/step-one` and `step-two` addresses redirect to the wizard.

Pre-fill only fills empty fields and is rule-based (`apps/api/src/modules/resumes/resume-profile-extractor.ts`): no AI provider and no cost. The candidate reviews everything before it is saved.

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/resumes/upload` | Stores the resume and now also returns `suggestions` for the pre-fill (null when the text could not be read) |
| `PUT /api/v1/onboarding/candidate` | Saves one step: `{ step, ...fields }`. Omitted fields are unchanged, an empty string clears a field. Moves `onboardingStep` to `step + 1`, never backwards |
| `POST /api/v1/onboarding/candidate/complete` | Finishes the onboarding; 400 unless the profile has a city and a desired job title |
| `PUT /api/v1/candidates/me` | My profile; accepts the same fields with the same rules |

The former `POST /onboarding/candidate/step-2` and `step-3` endpoints still work for older clients.

## Data

Migration `apps/api/drizzle/0001_candidate_onboarding.sql` adds to `candidate_profiles` (allowed values in `apps/api/src/modules/candidates/candidate.constants.ts`, enforced by check constraints):

- Location: `country` (ISO code, e.g. `US`), `city`, `state`, `postal_code`, `willing_to_relocate`
- Preferences: `desired_job_types` (same values as job posts: `FULL_TIME`, `PART_TIME`, `CONTRACT`, `TEMPORARY`, `INTERNSHIP`), `desired_work_settings` (`IN_PERSON`, `HYBRID`, `REMOTE`), `desired_pay_min` + `desired_pay_period` (`HOUR` … `YEAR`), `availability`, `work_authorized`, `requires_sponsorship`, `security_clearance` (`NONE`, `PUBLIC_TRUST`, `SECRET`, `TOP_SECRET`, `TS_SCI`)
- Experience: `education_level`, `recent_job_title`, `recent_employer`

The existing `location` column stays the display string ("Austin, TX", "Lyon, France"). The API derives it from city, state and country (`deriveLocation`), so talent search, AI matching and the employer pages keep working unchanged. The migration is applied automatically when the API starts.

## Tests

- API: `apps/api/tests/candidate-onboarding.test.ts` (in-memory PostgreSQL) and the location cases in `resume-extractor.test.ts`.
- Browser: `e2e/tests/candidate-onboarding.spec.ts` signs up a new candidate through the UI, uploads a generated PDF resume, checks the pre-fill, completes every step (with axe accessibility checks), reloads to check the resume point, and verifies My profile. Desktop and mobile. Run with `npx playwright test tests/candidate-onboarding.spec.ts` in `e2e/` against the Docker stack.

## Not done yet

- Recommendations and job search do not use the new preferences (job type, work setting, pay, clearance) yet.
- Employer pages do not show the new fields yet.
- Full work history and education entries (several jobs and schools) are left to the resume.
