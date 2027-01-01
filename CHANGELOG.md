# Changelog

**Author:** Ryan Naidji

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- Single-branch workflow: every branch was merged into `main`, which is now the only long-lived branch; `dev` and the old feature branches were deleted. Work happens on short-lived `feat/*` / `fix/*` branches from `main` (README, `docs/docker-and-ci-cd.md`, CI triggers).

- Log in and Sign up: one wider card with the "Continue with" buttons on the left and the form on the right, split by a vertical "or" line (stacked on screens under 760 px).
- Find jobs: "No jobs found." and "Clear search and filters" are centered on the page instead of sitting in the left column.
- Home page redesign: the navy banner with the logo pattern (same as Find jobs) holds the search, popular searches as links, and the large full-width team photo shown whole (no cropping), with the search over it from 1100 px and under it on smaller screens; below, on the logo backdrop, "How it works", "Explore jobs by sector" (all 12 sectors, each opening Find jobs filtered to it) and "Why TriMergePRO Careers". Find jobs reads a new `?sector=` link parameter.
- Find jobs rows: job type and pay are shown as tags, the posted date sits in the bottom-right corner, and the sector is no longer shown in the rows.
- Recruiter portal redesign (`docs/employer-portal.md`): a white top navigation bar (logo, section tabs, Post a job, Help, Notifications, Ask TriMerge, account) replaces the navy sidebar; Home shows a clickable hiring pipeline (New, Reviewed, Shortlisted, Interviewing, Hired) and plain "To review" and "Your jobs" lists; Candidates opens on a stage with `?stage=`. All features are kept.
- New Find jobs look (`docs/browse-jobs-layout.md`): navy TriMerge banner with the search, filter pills under it, a clean list of jobs on the left (one panel, rows split by thin lines, arrow keys move through it) and the full job description on the right; sort is a Most relevant / Newest list; on phones a job opens full screen with a close button.
- Simpler log-in page (`docs/sign-up.md`): the same card as sign-up (email, password with "Forgot password?", Log in, Create an account); the side panel and badges are removed, and the error no longer disappears after 3 seconds.
- Simpler sign-up page (`docs/sign-up.md`): one card with name, email, password, confirmation and terms; the side panel, step chips, repeated explanations and the unused "receive updates" checkbox are removed.
- Phone numbers are formatted with the country code, parentheses and dashes (`+1 (786) 798-1255`), formatted while typed, stored in international form and checked for the chosen country code (profile, onboarding, recruiter candidate page; `app/util/phone.ts`, libphonenumber-js).
- Profile page laid out like the big job boards (`docs/simplified-candidate-pages.md`): centered header (photo or initials with a camera button, name, location, phone and email, "Recruiters can find you" setting window with Password and account), Resume and Preferences tabs, resume card with a first-page preview and a full preview window, "About you" window with one Save. `/settings` is again the Password and account page for candidates.
- Profile page redesign (`docs/simplified-candidate-pages.md`): an "About you" card (profile photo or initials, first and last name, title, phone with "Show my number to recruiters", country and location, work authorization), then tabs Resume (PDF preview without toolbar), Contact (email, LinkedIn, website), Preferences (several job titles, minimum base pay, commute, job types, work schedule, work areas, relocation, "available to start immediately"), Experience (work history with several jobs, qualifications) and Account. Every value is edited on its own.
- No account menu any more: signed-in users get a red Log out button in the top bar; admins get Dashboard and Settings links. Candidate settings (change password, delete account) moved to a new Account section at the end of Profile, and `/settings` sends candidates there (`docs/navigation.md`).
- My jobs redesign (`docs/simplified-candidate-pages.md`): the logo backdrop from Find jobs, five equal tabs that always fit (no sideways scrolling), job cards with colored status badges.
- Candidate top bar: Find jobs, My jobs and Profile are links in the bar (icons only on phones); the avatar menu keeps Settings and Log out (`docs/navigation.md`).
- Find jobs page: a faint backdrop drawn from the logo mark behind the search bar (`docs/browse-jobs-layout.md`).
- Simpler top bar (`docs/navigation.md`): visitors see Find jobs, Log in and Sign up; candidates see Find jobs and My account. About and Contact stay in the footer; the duplicate "Candidates" link, the phone menu with its slogan and the "Employers / Post Job" link are removed.
- Browse jobs search is live (results follow the typing after 300 ms), with a heading such as "analyst jobs in Dayton, OH" and "Sort by: relevance - date" above the list (API `sort=relevance|date`). "Your location" is the first option of the Where list (browser position -> nearest US city via `GET /api/v1/public/locations/nearest`), and Distance works without a city by using that location. `Permissions-Policy` now allows `geolocation=(self)`. Job details no longer show requirement tags or a Skills section, and Benefits come last.
- Browse jobs layout like the big job boards (`docs/browse-jobs-layout.md`): plain job list on the left (title, location, pay and job type tags, posted date; no sector logos) and the selected job's details in a sticky panel on the right (Apply / Save header, job details, benefits, full description). On phones the details open full screen with "Back to jobs". `JobCard` and `JobDetailDrawer` are replaced by `JobDetails`.
- Simpler candidate pages (`docs/simplified-candidate-pages.md`): Browse jobs has a centered "What / Where" search bar with a Find jobs button and two small filters instead of the left filter column; job cards no longer show "New" / "Top match" badges. My applications becomes **My jobs** with five plain-list tabs (Saved, Invitations, Applied, Interviews, Archived) and no counters. Saved jobs moved into the Saved tab (`/saved-jobs` redirects there); Recommended jobs is turned off (`/recommended-jobs` redirects to Browse jobs). My profile is a short summary in four sections, each with its own Edit form. Onboarding text is trimmed and Finish goes straight to Browse jobs. The account menu now lists My jobs, My profile and Settings.
- Candidate onboarding: the two former steps (`/personal-information/step-one`, `step-two`) are replaced by the wizard and redirect to it; login and the email-verified page send unfinished candidates to `/personal-information`; the resume help links point to My profile.
- Database moved from MongoDB to PostgreSQL 17 (`docs/postgresql-migration.md`): Drizzle ORM + node-postgres replace Mongoose; 10 tables with foreign keys, unique and check constraints (`apps/api/src/db/schema.ts`); SQL migrations in `apps/api/drizzle/` applied at API startup; UUID ids; related writes in transactions (password reset, invitations, account deletion, AI scores). The HTTP API keeps the same shapes (`_id` and `id`, nested user `profile`, private tags and marks). `DATABASE_URL` replaces `MONGODB_URI`; Docker `postgres` service (host port 5433) replaces `mongo`; `backup-db.sh` / `restore-db.sh` use `pg_dump` / `pg_restore`; tests use an in-memory PostgreSQL (PGlite) instead of mongodb-memory-server (104 API tests). Sessions from before the migration must log in again.
- TriMerge brand redesign so the site no longer looks like Indeed (`docs/brand-redesign.md`): navy and gold palette from the logo, warm background, Plus Jakarta Sans typeface, gold main buttons; job cards with a sector monogram and "New" / "Top match" badges, now keyboard-accessible; employer portal with a labeled navy sidebar (logo, "Create a job post", recruiter at the bottom), a new top bar ("Welcome back"), underlined sub-tabs and restyled tables, badges and marks. The home hero keeps its original layout (new search placeholders only).
- Browse jobs layout: filter column on the left, job cards in a grid, and job details in a slide-over panel (Escape, close button or a click outside closes it) instead of the list and details side by side.
- Employer home layout: key numbers (open jobs, awaiting review, interviewing, applications), "Awaiting your review" list with Review buttons, recent job posts and a shortcuts column.
- TriMerge-only wording: the "For TriMerge recruiters" page (was "For Employers"), the home page sections, the README and other texts now describe the careers site of TriMerge, where the TriMerge HR team posts openings and reviews applications, not a job board for other companies.

### Fixed
- Resume preview on the Profile page stayed blank in browsers older than about a year (Chrome 131, older Safari): it now uses the PDF.js legacy build, which supports them.
- Recruiter portal on phones: the "Post a job" button, shown as an icon only, now has an accessible name.
- Admin dashboard on phones: wide tables scroll inside their card instead of widening the page.
- Profile page on phones: the form and the resume file field shrink to the screen width (with the new typeface the page was wider than narrow phones and failed the CI mobile checks).

### Added
- Project overview: feature checklist against the assignment (done, partly done, next steps) and how the scope changed over time (`docs/project-overview.md`).
- Project overview: Azure deployment plan (GitHub Container Registry, Azure services, configuration, emails with Azure Communication Services, LLM on Azure OpenAI for the AI ranking, admin access) (`docs/project-overview.md`).
- Project overview (`docs/project-overview.md`): purpose, stack, what works, what is missing, scope and next steps; linked from the README.
- Recruiters and admins can change their first and last name in Settings (`PATCH /api/v1/settings/name`, `docs/employer-portal.md`).
- "Continue with Google / Microsoft / Apple / LinkedIn" buttons on the Log in and Sign up pages, display only for now (`docs/sign-up.md`).
- Candidate profile photo upload (`POST`/`DELETE /api/v1/candidates/me/photo`), stored as a private file; recruiters who received an application can see it.
- Database migrations `0003_profile_tabs` (desired job titles, work schedules, work areas, work history) and `0004_phone_visible`.
- `pdfjs-dist` (web) to show resumes as plain pages.
- `libphonenumber-js` (web) to format and check phone numbers.
- Sample jobs script (`docs/sample-jobs.md`): `seed-jobs.js --replace` replaces every job with 10 realistic TriMerge postings, including the real Functional Analyst – Senior (U.S. Air Force PRPS, Dayton, OH) posting.
- Browse jobs filters and location autocomplete (`docs/job-search-filters.md`): Pay (yearly, hourly pay converted), Distance (exact city or within 5–100 miles), Job type, Experience level, Date posted, plus Sector, shown as styled pill menus (navy when on, check mark on the current choice, full keyboard support) instead of native drop-downs. The Where box suggests US cities and states as you type (WAI-ARIA combobox) from a bundled GeoNames list (CC BY 4.0) served by `GET /api/v1/public/locations`; no third-party call. "Texas" lists every job in the state, "Remote" lists remote jobs. New job columns `latitude`, `longitude`, `location_state`, `experience_level` (migration `0002_job_search_filters.sql`); existing jobs are located when the API starts. Recruiters can set an optional experience level in the job post form; candidates see it in the job details. `GET /api/v1/jobs` and `/api/v1/public/jobs` accept `radius`, `payMin`, `experienceLevel`, `postedWithin`.
- Indeed-style candidate onboarding (`docs/candidate-onboarding.md`): after sign-up, a five-step wizard at `/personal-information` with a progress bar (resume first, then contact and location, job preferences, experience and skills, review). The uploaded resume pre-fills phone, city / state / ZIP, job title, experience, LinkedIn, skills and summary. Each step is saved, and the candidate resumes at the saved step after leaving. New profile fields (country, city, state, postal code, relocation, job types, work setting, minimum pay, start date, US work authorization, sponsorship, security clearance, education, most recent job and employer) in migration `0001_candidate_onboarding.sql`, also editable on My profile. API `PUT /api/v1/onboarding/candidate` and `POST /api/v1/onboarding/candidate/complete`; `POST /api/v1/resumes/upload` now returns pre-fill suggestions; the resume extractor detects a US city, state and ZIP code. API tests and a Playwright sign-up-to-profile test (desktop and mobile, with axe checks).
- AI ranking of a job's applicants (Gerri request #2, "top 5-10 resumes with AI"): new **Candidates › AI ranking** tab with Top 5 / 10 / 20 / 50, advisory % match, recruiter summary, required skills met / missing, progress counts and a "Score applicants" button; "Sort by: AI match" and a score badge in Manage candidates; an "AI match" box on the candidate page. API `GET` / `POST /api/v1/applications/employer/ai-ranking`. See `docs/ai.md`.
- Swappable LLM for AI matching (`apps/api/src/modules/ai-matching/llm-client.ts`): `LLM_PROVIDER` = `groq` (free tier, default for tests) | `ollama` | `openrouter` | `openai` | `anthropic` (Claude, structured outputs) | `custom`, with `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`, `LLM_MIN_INTERVAL_MS`.
- AI ranking tests with an in-memory database and a mocked LLM (no real API call).
- Candidate page like Indeed (`/employer/candidates/<applicationId>`): back link with "2 of 20" and previous / next, header with job and contact buttons, Resume (PDF shown in the page) / Application / Profile tabs, side column with hiring stage, private mark, contact and other applications; notifications open it directly. API `GET /api/v1/applications/employer/:id`.
- Employer accounts by invitation (`docs/employer-invitations.md`): admins invite TriMerge recruiters from a new "Recruiter invitations" tab in `/admin` (email sent, link also shown); the recruiter sets name and password on `/accept-invite` and lands in the employer portal. API `POST/GET/DELETE /api/v1/invitations`, `POST /api/v1/invitations/lookup`, `POST /api/v1/invitations/accept`; `WEB_APP_URL` setting.
- Employer Candidates page (portal phase 3, Indeed-style): job selector, hiring-stage tabs with counts, search, sort, private ✓ / ? / ✗ marks with a filter, candidate rows with role, experience, skills and activity, and a side panel with contact details, status, files and cover letter.
- Find candidates: people who applied to the employer's other jobs and fit the selected job (rule-based, no AI), with fit score, matching skills and "Invite by email"; "Matches" link in the jobs table.
- `INTERVIEWING` application stage (API, employer and candidate pages).
- `GET /api/v1/applications/employer`, `GET /api/v1/applications/employer/find-candidates`, `PATCH /api/v1/applications/:id/interest`.
- Employer jobs table (portal phase 2, Indeed-style): search by title, status pills, location, tag and sort filters, candidate counts (All / New) per job, Open / Closed status select, drafts with "Finish posting", `⋯` menu (Manage tags, Delete job), pagination; card layout on phones.
- Private job tags: "Manage tags" dialog, Tags page (`/employer/jobs/tags`) with job counts, rename and delete; `GET /api/v1/jobs/employer/tags`, `PATCH` / `DELETE /api/v1/jobs/employer/tags/:name`. Tags are never returned to candidates or visitors.
- `GET /api/v1/jobs/employer/my-jobs` filters (`status` list, `search`, `location`, `tag`, `sort`) and per-job candidate counts from one aggregation.
- Employer portal shell inspired by Indeed for Employers (phase 1 of `docs/employer-portal-redesign.md`): dark icon rail (Create new, Home, Jobs, Talent search, Candidates, Interviews, Analytics, Tools), top bar with "Post a job" and an account menu, page headers with sub-tabs. New routes under `/employer`: Home with recent job activity and section cards, Jobs, Create new (`/employer/jobs/new`), Candidates, Talent search, Company profile, Tools, and placeholders for Interviews and Analytics.
- `docs/employer-portal-redesign.md`: structure of the Indeed for Employers portal (observed read-only) and the proposed TriMerge employer portal (routes, mapping, phases).
- Job-post wizard rebuilt as one question per screen (Indeed-style): template or new post, title, location type, location, number of hires, hiring timeframe, job type (now with Temporary), pay (range / starting / maximum / exact, per hour to per year), 17 benefits, description, screening questions, and a review with Edit links, preview and confirm. See `docs/job-posting-workflow.md`.
- U.S. citizenship requirement on job posts: badge on the job, required "Are you a U.S. citizen?" question in the application, enforced by the API (`isUsCitizen` stored on the application).
- Editable application settings per job (application method, require resume, application updates email, accommodations contact, fair chance hiring, background check), shown on the job post and enforced when applying.
- Unit tests for the new job and application validation.
- `scripts/seed-demo.mjs`: demo candidate, employer (with 3 jobs) and admin logins for local testing.
- Job departments aligned with TriMerge's 12 sectors (Government & Public Sector, Technology, Accounting & Finance, Emergency Management…); legacy values still accepted and shown with readable labels (#62).
- Employer applicant manager: real candidate details, cover letter, documents, search and status filter, and a status control (New, Reviewed, Shortlisted, Not selected, Hired) with email to the candidate (#47, #48).
- Candidate account menu (My applications, Recommended jobs, Saved jobs, My profile, Settings, Log out), keyboard accessible, also in the mobile menu (#49).
- "My profile" page: edit details and skills, replace the resume, "Visible to employers in talent search" setting (#50, #60).
- Saved jobs: "Save job" button (aria-pressed) and `/saved-jobs` page (#51).
- Recommended jobs (rule-based, no AI): `GET /api/v1/recommendations/jobs` and `/recommended-jobs` page (#52).
- Company logo upload in the employer Company tab; company name and logo shown on public job postings (#53).
- Employer dashboard overview numbers (#54).
- Automatic session renewal: `SessionKeeper` refreshes the 15-minute access token before it expires and `authFetch` retries once after a 401 (#55).
- `POST /api/v1/auth/logout` revokes the refresh token; the site calls it on logout (#56).
- Settings page with a working change-password form (the device stays signed in) and self-service account deletion with password confirmation, `DELETE /api/v1/account` (#57, #58).
- Private documents: resumes and cover letters served only through `GET /api/v1/files/:folder/:name` to the owner, employers who received the application, and admins (#59).
- `docs/plan-phase-2.md`: audit of API features missing from the website and the phase 2 plan; GitHub milestones M7–M10 and issues #47–#70 on the fork.
- Local email driver (`MAIL_DRIVER=console`): emails and OTP codes are printed in the API logs, so no Mailgun account is needed locally.
- Storage abstraction (`apps/api/src/lib/storage.ts`) with a local disk driver (`STORAGE_DRIVER=local`) next to Cloudinary; files get random names.
- API tests for the local storage driver, error handling and CORS (27 tests in total).
- `docs/local-development.md`.
- Equal Employment Opportunity Statement page at `/eeo-statement`, linked from the footer (#10).
- `robots.txt` and a sitemap generated with Next.js metadata routes, listing public pages only (#12).
- Page titles and meta descriptions for every route, with a `%s | TriMergePRO Careers` template and Open Graph defaults; private pages are `noindex` (#13).
- Security headers on the web app: CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed (#18).
- Admin dashboard at `/admin`: search and filter users, suspend/reactivate/delete accounts, search jobs and change their status; admins are redirected there after login (#9).
- `create-admin` script to create or promote an administrator (`apps/api/src/scripts/create-admin.ts`) (#9).
- `scripts/e2e-workflows.mjs`: 30 end-to-end checks of the candidate, employer, visitor, admin and access-control workflows against the Docker stack (#6).
- `scripts/backup-db.sh` / `scripts/restore-db.sh` and `docs/backup-and-recovery.md`; restore verified (#25).
- `docs/security-review.md` (route authorization matrix) and `docs/issues.md` (defect log) (#8, #19).
- `docs/audits.md`: Lighthouse/axe results; all public pages now score 100 for accessibility, best practices and SEO (#7).
- Secret scanning with gitleaks in CI (`secrets` job) and `docs/secrets.md` (inventory, review results, rotation plan) (#22).
- `SlowRequestNotice`: after 4 s of waiting (login, sign-up, job list) users are told the server may be starting up (#32).
- Resume pre-fill without AI: `POST /api/v1/resumes/parse` extracts email, phone, LinkedIn, headline, years of experience, skills and summary with rules (nothing stored); onboarding steps 1 and 2 pre-fill empty fields (#34).
- AI matching safeguards: skipped instead of failing when no OpenAI key, monthly cap `AI_MATCHING_MONTHLY_LIMIT`, clear 400 on retry when disabled, "advisory only" notice; `docs/ai.md` (#33).
- Playwright browser smoke tests in `e2e/` (32 tests, desktop and mobile) and a CI `e2e` job that starts the Docker stack and runs the workflow checks and the browser tests (#44).
- Job description assistant (no AI): "Draft from job title" fills empty sections from role templates; inclusive-language check flags biased wording with suggestions (#40).
- Talent search for employers at `/talent-search` and `GET /api/v1/candidates/search`: keyword, skill and location ranking over active candidates, minimal data returned (#41).
- Local location data replaces countriesnow.space: static country and US state lists, free-text city; the domain is removed from the CSP (#43).
- Root `package.json` with shortcut scripts (`stack:up`, `test:workflows`, `test:browser`...); stray root dependencies and lockfile removed (#42, partial).
- Workflow checks extended to 52 (returning candidate, existing employer, password reset/change, bookmarks, uploads, talent search); Playwright logged-in tests with axe (56 browser tests).
- Cross-browser regression run (Chrome, Edge, Firefox, WebKit desktop and iPhone): `docs/testing-results.md` (#36); `ALL_BROWSERS=1` Playwright projects.
- `docs/final-report.md`: completion report, remaining issues and launch recommendation (#38).
- Login inputs have `name` and `autocomplete` attributes (password managers, accessibility).
- Rate limiting: 10 attempts / 15 min per IP + email on login, registration, OTP and password reset; 600 requests / min per IP on the whole API (#20).
- Docker: `Dockerfile` for `apps/api` and `apps/web`, `docker-compose.yml` with MongoDB (#26).
- Adapter route running the Netlify Functions outside Netlify (#27).
- GitHub Actions CI (API tests and build, web typecheck and build, Docker builds) (#28) and CD publishing images to GHCR (#29).
- `apps/web/.env.example`; missing variables added to `apps/api/.env.example`.
- GitHub milestones (M0–M6, backlog), labels and 45 issues on the fork.
- `docs/docker-and-ci-cd.md`.
- `docs/launch-plan.md`: prioritized plan to reach a launch-ready MVP by 2026-10-30.
- `docs/repository-restructure.md`: how the original repository was analyzed and restructured.
- Rule to document continuously during development (`CLAUDE.md`, README).

### Fixed
- Employer side menu: hovering or tabbing to an item no longer scrolls the collapsed menu sideways (icons disappeared and the highlight shifted).
- Benefits, screening questions and pay type chosen in the job-post wizard were silently dropped by the API; they are now stored.
- The "Create Job Posting" button on Browse Jobs opened an older form; it now opens the job-post wizard.
- Swagger UI at `/api-docs` listed no endpoints in the Docker image: the OpenAPI scan looked for `./src/**/*.ts`, which does not exist in the compiled build; it now resolves `modules/**/*.{ts,js}` from the config file (51 paths documented).

### Security
- Public employer sign-up is refused (403) on `/onboarding/register` and `/auth/register`; employer accounts exist only by admin invitation (single-use, 7-day links, token stored as a hash).
- The auth rate limit counts invitation requests per invitation token instead of per IP only.
- `GET /dashboard/employer/job/:jobId/candidate-matches` no longer returns every candidate's email and resume text; it follows the talent-search rules (visible, active candidates; minimal data).
- Employer marks on applications are `select: false` and never returned to candidates.
- Removed logs of the MongoDB URI, access tokens, API responses, login responses and OTP codes (#17).
- Error responses no longer include stack traces; malformed JSON returns 400, oversize bodies 413, disallowed origins 403 (#45).
- CORS: `*` is rejected and production origins must be HTTPS; default allowlist reduced to the web origin (#23).
- User-controlled values (job title, status) are HTML-escaped in notification emails.
- JSON request bodies are limited to 1 MB.
- `POST /api/v1/applications` required no authentication (auth was commented out); it now requires a signed-in candidate (#19).
- Applications were saved without `candidateId` (commented out), so candidates never saw their applications.
- Suspended users could keep refreshing tokens for 7 days; refresh now requires an active account and suspension revokes all refresh tokens.
- Search filters escape user input before using `$regex` (ReDoS); invalid ObjectIds return 400 instead of 500.
- `GET /api/v1/candidates/:id` (personal data) is restricted to employers and admins (#19).
- Uploads are validated by content (magic bytes), not only by extension and browser MIME type; uploaded files are served with `nosniff`, a sandbox CSP and `Content-Disposition: attachment` for documents (#21).
- The web app falls back to the local API instead of the production API when `NEXT_PUBLIC_API_URL` is missing.

### Changed
- AI matching is now opt-in (`AI_MATCHING_ENABLED` defaults to `false`) and runs in a background queue, one call at a time; applying no longer waits for the AI. Scoring on apply only with `AI_MATCHING_ON_APPLY=true`.
- Public sign-up is for candidates only: the "Hiring (employer)" option, the employer company-detail steps (`/recruiter-information/*`, `POST /onboarding/recruiter/step-2|3`) and "Post a Position" sign-up links are removed; the For Employers page offers recruiter login and access requests. Public job postings show "TriMerge" as the company.
- Demo seed, workflow checks and browser tests create the employer through an invitation; browser tests share one admin session for 10 minutes.
- TriMerge is the only company on the platform: the employer Company profile page, its account-menu and Tools links are removed (`/employer-dashboard?tab=company` now goes to `/employer`); demo and test employers use "TriMerge" as company name; the job-post page no longer shows a company name.
- Job-post page without the surrounding frame; Notifications bell without its text label.
- The job-post wizard is now a page inside the employer portal (side menu and top bar stay visible): `/employer/jobs/new` to create, `/employer/jobs/<id>/edit` to edit a job or finish a draft; Exit or save returns to the jobs table.
- Employer portal top bar, like Indeed: Help menu (Ask TriMerge, contact support, policies), Notifications bell with a badge and the latest applications awaiting review, account menu with a person icon and the email, and an "Ask TriMerge" button that opens the help assistant (its floating button is hidden in the portal). The "Post a job" button moved out of the top bar (Create new in the side menu and the Jobs page keep it).
- Employer Home no longer shows the key-number tiles (Open jobs, Drafts, Applications…); they remain on the Analytics page.
- Application status emails use readable stage names ("Interviewing", "Not selected") instead of codes.
- The old per-job applicant manager (`candidate-overview`) is replaced by the Candidates page.
- Employer Home and the Jobs page load candidate counts with the jobs instead of one request per job.
- Employers now land on `/employer` after login; `/employer-dashboard` redirects to the matching `/employer` page (old `?tab=` and `?new=1` links keep working).
- Browser tests updated for the new employer routes and the one-question-per-screen job-post wizard.
- Privacy policy explains talent-search visibility, the opt-out and that documents are only shared with employers the candidate applies to (#60).
- "Ask TriMerge AI" widget renamed "Ask TriMerge": typed questions are now answered from a built-in FAQ (14 topics, keyword matching in the browser, no AI provider, no cost, no data sent) instead of a canned "I can't answer yet" reply (#35).
- Privacy policy: added Service Providers, Resume Processing and Automated Tools, and Data Retention sections; removed claims about analytics cookies the platform does not use; account deletion is by request (#11). Draft, needs legal review.
- Error messages are announced to screen readers (`role="alert"`) and no longer disappear after 3.5 s on sign-up; blocking `alert()` removed (#32).
- The decorative auth card animation plays once (4.5 s) instead of forever (WCAG 2.2.2; it also blocked automated clicks in WebKit).
- Accessibility: sequential headings, contrast fix, 40 px password toggles, labels on search/password/OTP fields, always-visible keyboard focus, reduced-motion support (#24).
- Responsive: browse jobs stacks on phones with a full-screen job panel; stacked search bar; navbar buttons no longer wrap (#31).
- Brand name unified to "TriMergePRO" across the web app (#15).
- About page: removed placeholder and unverified copy (fake benefits, developer jargon); homepage no longer calls the platform a firm (#14).
- Footer legal links are now absolute, so they work from nested pages.
- Docker Compose: MongoDB published on `127.0.0.1:27018` only, uploads volume, local email/storage drivers.
- Mailgun and Cloudinary variables are now optional; they are only required when their driver is selected.

### Removed
- Dead code: unused components (ActionMenu, ApplicantsList, chart, CreateListingModal, PostJobModal), hooks (useApplicationAIMatch, useAutoAuth, useGetApplicationsForJob, useGetUser), the orphan `/candidate-overview` route and two unused `*Old` API functions (#64).
- MFA mockup pages (`/mfa`, `/mfa/set-up`) that looked functional but did nothing (#61).
- Mockup change-password page (now redirects to Settings).

### Added
- Browse Jobs filters by sector and employment type (#95).
- Employers can close and reopen a job from the dashboard (#90).

### Fixed
- Employers can sign up from the website; the recruiter link preselects the employer option (#87).
- Candidate onboarding no longer fails with a resume and no LinkedIn URL (#88).
- Editing a job keeps its city (#89).
- Sign-up and password reset forms check the real 12-character password rule (#91).
- Browse Jobs shows the real job count and loads every job; signed-in users no longer see drafts or closed jobs there (#90, #92).
- Accounts that did not finish onboarding return to it at login, and the API refuses applications without a candidate profile (#93).
- Jobs already applied to show "Applied" instead of "Apply Now" (#94).
- Refresh tokens now have a unique ID: two logins by the same user in the same second no longer get an identical token that could be revoked together (#84).
- Admins are no longer treated as candidates: their account menu has Admin dashboard and Settings only, and "Apply Now", "Save job" and "Delete account" are not offered (#72).
- Page access by account type: `RequireRole` sends visitors to `/login` and other account types to their own home page, on candidate, employer, Settings and onboarding pages; employers no longer see a raw "Forbidden", and visitors are no longer told their session expired (#73, #75, #76, #77, #78, #79).
- Signed-in users skip `/login` and `/join-now` (#80).
- Employers and visitors keep their normal navbar on `/browse-jobs` (#74).
- The help assistant starts in Employer mode for employers (#81).
- Removed the unused `updateProfile` context function, which would have erased the stored account type (#82).
- ESLint: 0 errors (was 51); lint is now blocking in CI; `set-state-in-effect` kept as a documented warning (#63).
- Resume/cover-letter picker in the application form is a real button (keyboard and screen readers); editor toolbar works with Enter/Space (#63).
- Applying for a job uses the session-renewing fetch, so an expired token no longer fails the application.
- Visitors could open the application form and only get an error at the end; "Apply" now asks them to log in first.
- Account deletion (admin or self-service) now also deletes the user's uploaded files.
- `PUT /candidates/me` creates the profile if the candidate skipped onboarding.
- The job title in the job details panel is now a heading (screen readers).
- Candidate "My applications" page showed hard-coded sample data; it now loads the candidate's real applications and statuses.
- Employer dashboard and "Post a Job" wizard were unusable on phones (page wider than the screen, Next button off-screen).
- 57 low-contrast grey text elements on logged-in pages (WCAG 1.4.3).
- Frontend no longer hard-codes the production API URL; uses `NEXT_PUBLIC_API_URL` (#16).
- API no longer crashes at startup when `OPENAI_API_KEY` is not set.
- Outdated assertion in `tests/resume.test.ts`; all 19 API tests pass.

## 2026-10-28 — Monorepo restructure

### Added
- `scripts/seed-demo.mjs`: demo candidate, employer (with 3 jobs) and admin logins for local testing.
- `CHANGELOG.md` to track notable changes.
- Root `CLAUDE.md` with project rules (English-only outputs, changelog, branching).
- `dev` integration branch; `main` is now the default, protected production branch.

### Changed
- Merged the frontend (`feat/frontend-update`) and backend (`feat/backend`) into a single monorepo on `main`, keeping the full history of both.
- Moved the frontend into `apps/web`; the backend stays in `apps/api`.
- Rewrote the root README: structure, setup, branching workflow, deployment, documentation index.
- Replaced the default Next.js README in `apps/web` with project-specific documentation.

### Removed
- Obsolete branches already contained in `main`: `FinalBranch`, `MergedBranch`, `wilsonNextJSFrontend`, `feat/old-backup`, `sign-Up-Fix`, `fix/Job-creation`, `feature/auth-module`, `feature/backend-core`, `feat/frontend-update`, `feat/backend`.
- Reference to the non-existent `packages/shared` folder from the README.
