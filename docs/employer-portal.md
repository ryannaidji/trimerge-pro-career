# Recruiter portal: navigation, Home and name settings

**Author:** Ryan Naidji
**Date:** 2026-12-15

The recruiter portal (`/employer`) keeps every feature (jobs, job-post wizard, candidates with hiring stages, private marks and AI ranking, talent search, interviews, analytics, tools, notifications, Ask TriMerge) with a new layout that no longer follows Indeed Employer. It replaces the navy sidebar described in `docs/brand-redesign.md`.

## Top navigation (`apps/web/app/(employer)/employer/EmployerShell.tsx`)

No sidebar. One white bar stays at the top of every portal page:

- the TriMergePRO logo with a small navy **Recruiting** tag (hidden below 1400 px);
- the section tabs: Home, Jobs, Talent search, Candidates, Interviews, Analytics, Tools (gold underline on the current one);
- **Post a job** (gold), then icon buttons: Help (menu: Ask TriMerge, contact support, privacy, terms, accessibility), Notifications (applications awaiting review, with a count), Ask TriMerge, and the account menu (name and email, Settings, Log out).

The pages use the full width below the bar (up to 90rem, centered). Below 1280 px the tabs move to a second row and scroll sideways; on phones "Post a job" shows only its + icon.

## Home (`EmployerHome.tsx`)

- "Hello, {first name}" with the number of open jobs and of applications, and **Review candidates**.
- **Hiring pipeline:** one strip with New, Reviewed, Shortlisted, Interviewing and Hired and their counts. Each opens Candidates on that stage (`/employer/candidates?stage=PENDING`, `REVIEWED`, …; `CandidatesClient.tsx` reads `?stage=`). New is underlined in gold when applications are waiting. On phones the strip scrolls sideways.
- **To review** (the five newest applications awaiting review, with Review) and **Your jobs** (the five newest jobs with "N new · N total"), as plain lists with thin separators.
- Small links at the bottom: Talent search, Interviews, Analytics, Tools.

Data: the same three API calls as before (`/jobs/employer/my-jobs` twice, `/applications/employer?status=PENDING&limit=5`, whose `counts` give the pipeline).

## Your name (Settings)

Recruiters and admins change their first and last name on `/settings` (**Your name**, above Change password). `PATCH /api/v1/settings/name` with `{ firstName, lastName }` (trimmed, 1 to 80 characters) updates `users.first_name` / `last_name` for any signed-in account and returns `{ user: { firstName, lastName } }`; the page then updates the signed-in user, so the portal's account menu and the "Hello" greeting show the new name at once. Candidates keep changing their name in Profile > About you.

## Tests

- API: `apps/api/tests/settings-name.test.ts` (recruiter, admin and candidate; empty, too long and missing names; visitors refused).
- Browser: `e2e/tests/logged-in.spec.ts` ("employer: change first and last name in Settings", the portal top bar test, the candidates and hiring-stage tests).
