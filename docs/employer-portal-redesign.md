# Employer portal redesign (inspired by Indeed for Employers)

> **Update 2026-12-10:** the portal keeps this structure (routes, sections, features), but its look was redesigned with the TriMerge brand so it no longer resembles Indeed. See `docs/brand-redesign.md`.

**Author:** Ryan Naidji
**Date:** 2026-11-28
**Status:** Phases 1–3 done (shell, navigation, Home, Jobs, Candidates); phases 4–5 to do

## Source

On 2026-11-28 we looked at the Indeed for Employers website through the TriMerge employer account. We only viewed pages and did not create, change or delete anything. We captured the page structure only and did not copy any candidate data. We did not open individual candidate profiles, because opening one marks the application as seen. The job detail page asked for extra verification, so we stopped there.

## What Indeed does

### Global layout
- **Left icon rail** (dark, can be expanded with the menu button): `+` Create new, Home, Jobs, Smart Sourcing, Candidates, Interviews, Analytics, Tools.
- **Top bar**: logo, Help, Notifications, Messages, account menu (email), "Ask Scout" assistant button.
- Each section has a **page title followed by pill sub-tabs** (e.g. `Jobs | All jobs · Tags`, `Interviews | All interviews · Interview availability`, `Tools | Overview · Action Center · ATS Integrations · Automations …`) and a primary action on the right (`Post a job`).
- Dismissible banners for alerts (2FA, review required, new features).

### Create new (`/job-posting/choose-flow`)
- "Create a job post" → "How would you like to post your job?"
  - **Use a previous job as a template** ("Save time" badge): search by title, filters Status / Location / Tags, sort (Newest), list of past jobs (title, location, date).
  - **Create a brand new post**.
- `Continue` → one-question-per-screen wizard (already rebuilt in TriMerge as `JobPostWizard`).

### Home (`/home`)
- "Welcome, {first name}" + "Update info".
- Promotional/insight card ("Competition is high for some of your jobs").
- **Recent job activity**: 4 job cards with title, location, and links: _N active candidates_, _N awaiting review_, _N unread messages_; "View all jobs".
- **Section cards grid**: Jobs (Post a job, View jobs posted by me), Smart Sourcing (View matched candidates), Candidates (Review recent candidates, View messages), Upcoming interviews (See all), Brand, Analytics (Go to Hiring Insights), Tools.

### Jobs (`/jobs`)
- Sub-tabs: **All jobs**, **Tags**.
- Filters: Needs review (count badge), Status (multi), Title, Location, Plan, Assignee, "N filters applied", result count.
- Table: checkbox, star, **Job title** (+ location), **Candidates** (All · New · Matches, each clickable), Plan, **Date posted** (relative + absolute), **Assignee**, **Job status** dropdown (Open / Paused / Closed / Draft / Flagged), `⋯` actions.
- Drafts show "Your job post is incomplete → Finish posting".
- Pagination.
- **Tags** page: table Tag name, Description, Jobs (count link), Creator, Date created, Date modified, edit/delete, `+ Create tag`.

### Candidates (`/candidates`)
- Job selector at the top ("All open and paused jobs ▾"), `Add candidate`.
- Tabs: **Recruiting Assistant**, **Find candidates** (matches for a job), **Manage candidates**.
- Pipeline stage tabs with counts: Invited · All applications · New · Reviewing · Contacting · Interviewing · Rejected · Hired.
- Toolbar: Sort by (apply date), Location, Interest marked, Search candidates.
- Rows: name, location, "Applied {date}", job applied to (link); **work experience** (last 2 roles with company and years); **Activity** ("New application", "Awaiting review · for N days", "Reviewing", "Marked undecided · Send message"); **Interest** quick buttons ✓ Shortlist / ? Maybe / ✗ Reject; `⋯` (Message, Call, Set up interview, Mark as hired, Delete).
- Pagination "Showing 1–20 of N".

### Interviews (`/interviews`)
- Sub-tabs: All interviews, Interview availability.
- Account filter; list tabs Upcoming · Pending · Action needed · Past (counts); detail panel on the right; empty state "You don't have upcoming interviews".

### Analytics (`/hiring-insights`)
- Month selector; form Country / Job title or category / Job location → "Generate report" (market data: salary, job seekers, competition).

### Tools (`/tools`)
- Sub-tabs + overview cards: Action Center, ATS Integrations, Automations, Employer products, Insights, Employer Guide, AI Job Description Generator.

### Smart Sourcing (`resumes.indeed.com`)
- Sub-tabs: Find candidates, Plans and Pricing, Projects, Saved searches; country selector.
- Search bar "Job title, skills, companies" + "City, state, or ZIP" + popular searches.

### Messages (`/messages`)
- Inbox list on the left (filter by job), each thread shows "Applied to {job}", candidate name, last message, date; conversation pane on the right.

## TriMerge today

`/employer-dashboard` is one page with three tabs (Jobs, Applications, Company) and a collapsible sidebar, plus `/talent-search`. The job-post wizard (`JobPostWizard.tsx`) already follows the Indeed flow.

## Proposed TriMerge structure

| Indeed | TriMerge route | Built from | Notes |
|---|---|---|---|
| Left rail + top bar | `app/(employer)/layout.tsx` shared shell | existing sidebar | Rail: Create new, Home, Jobs, Talent search, Candidates, Interviews, Analytics, Tools. Top bar: Help, Notifications, Messages, account menu. |
| Create new | `/employer/jobs/new` | `JobPostWizard` (template / new step already exists) | Add search + filters on the template list. |
| Home | `/employer` | dashboard overview numbers (#54) | Welcome, recent job activity cards, section cards. |
| Jobs + Tags | `/employer/jobs`, `/employer/jobs/tags` | jobs API | Filters, counts All/New per job, status dropdown, drafts, tags (new field `tags[]` on Job). |
| Candidates | `/employer/candidates` | applicant manager (#47, #48) | Job selector, stage tabs with counts, interest ✓ ? ✗, experience summary. "Find candidates" = rule-based matches for a job (also covers the feedback "recommend people who already applied to other jobs"). |
| Interviews | `/employer/interviews` | **new** `interviews` module | Schedule from a candidate, Upcoming / Pending / Past, email via console driver. |
| Analytics | `/employer/analytics` | **new** aggregation endpoint | Our own numbers only (views, applications per job, stage funnel, time to hire). No external market data (free stack). |
| Tools | `/employer/tools` | existing assistants | Cards: Job description assistant (#40), inclusive-language check, resume parser, export. |
| Smart Sourcing | `/employer/talent-search` | existing talent search (#41) | Restyle: search + location, saved searches. |
| Messages | `/employer/messages` | **new** `messages` module | Optional, later phase. |

All of it stays free and local: no paid AI or external data (see the local-only rule).

## Phases

1. **Shell and navigation**: shared employer layout (rail + top bar + page header with sub-tabs), routes, redirects from `/employer-dashboard?tab=…`.
2. **Home and Jobs**: home overview, jobs table with filters/status/drafts, tags.
3. **Candidates**: pipeline stages, interest quick actions, job selector, Find candidates (cross-job matches).
4. **Interviews and Analytics**: interview scheduling module, employer analytics.
5. **Tools, Talent search restyle, Messages** (optional).

Each phase: `feat/*` branch on the fork, tests, docs, CHANGELOG entry, merge into `dev`.

## Phase 1: what was built

| Route | Content |
|---|---|
| `/employer` | Home: welcome, recent job activity (4 latest jobs with candidates and "awaiting review" counts), one card per section |
| `/employer/jobs/new` | "Create new": the job-post wizard as a page inside the portal (menus stay visible); Exit or save returns to `/employer/jobs` |
| `/employer/jobs/<id>/edit` | Edit a job or finish a draft in the same wizard (from Edit / Finish posting in the jobs table) |
| `/employer/jobs` | Jobs list (former Jobs tab) with the "All jobs" sub-tab |
| `/employer/candidates` | Applicant manager (former Applications tab); `?jobId=` preselects a job |
| `/employer/talent-search` | Talent search (#41), same page as `/talent-search` |
| `/employer/interviews` | Placeholder until phase 4 |
| `/employer/analytics` | Key numbers; detailed analytics in phase 4 |
| `/employer/tools` | Cards linking to the job description assistant, talent search and settings |

- Shell: `app/(employer)/employer/EmployerShell.tsx` (dark icon rail that expands to labels, top bar with Help, Notifications (applications awaiting review, badge), the account menu and "Ask TriMerge" (opens the offline help assistant via `openAskTriMerge()`), `EmployerPageHeader` with pill sub-tabs). Styles: `.emp-*` in `app/styles/index.css`. On phones the rail becomes a horizontal bar at the top.
- The site navbar is hidden on `/employer/*` because the shell has its own top bar.
- `/employer-dashboard` now redirects: `?tab=applications&jobId=…` → `/employer/candidates?jobId=…`, `?tab=company` → `/employer` (the company profile page was removed: TriMerge is the only company), `?new=1` → `/employer/jobs/new`, anything else → `/employer`.
- Employers land on `/employer` after login (`RouteGuards` home page).

## Phase 2: what was built

### Jobs table (`/employer/jobs`, `app/(employer)/employer/jobs/EmployerJobsTable.tsx`)

| Indeed | TriMerge |
|---|---|
| Filters: Status, Title, Location, result count | Search by job title, status pills (Open / Closed / Draft, `aria-pressed`), location, tag, sort (newest, oldest, title), result count, "Clear filters" |
| Columns: Job title, Candidates (All · New · Matches), Date posted, Job status, `⋯` | Job title (link to its candidates, department, location, tags), Candidates (All · New, links), Date posted (relative and full date), Job status (Open / Closed select), Edit and `⋯` (Manage tags, Delete job) |
| Draft: "Your job post is incomplete → Finish posting" | Same: drafts show the note and a "Finish posting" button that reopens the wizard |
| Pagination | 20 jobs per page, Previous / Next, "Showing x–y of N" |
| Sponsored plan, Assignee, Starred | Not built: TriMerge has no paid plans and one recruiter per employer account |

On phones each row becomes a card with the column name above each value; explicit ARIA table roles keep the table readable by screen readers.

### Tags (`/employer/jobs/tags`)

- Private labels to group jobs (for example by contract or client), added from a job's `⋯ › Manage tags` (up to 20 per job, 40 characters each, duplicates merged without case).
- The Tags page lists each tag with its number of jobs (link to the filtered table) and last use; tags can be renamed (merged if the new name exists) or deleted (the jobs are kept).
- Privacy: `tags` is `select: false` in the Job model, so public listings, job details, recommendations and admin responses never include it; only the employer's own queries ask for `+tags`.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/jobs/employer/my-jobs` | Now takes `page`, `limit` (≤100, default 20), `status` (comma list), `search` (title), `location`, `tag`, `sort` (`newest`, `oldest`, `title`); each job includes `candidates.total` and `candidates.new` (PENDING applications) from one aggregation |
| `GET /api/v1/jobs/employer/tags` | Tags with job counts |
| `PATCH /api/v1/jobs/employer/tags/:name` | Rename a tag on all of the employer's jobs (`{ "name": "…" }`) |
| `DELETE /api/v1/jobs/employer/tags/:name` | Remove a tag from all of the employer's jobs |
| `PUT /api/v1/jobs/:id` | Accepts `tags` |

Home (`/employer`) now gets its "Recent job activity" counts from `my-jobs` (one request instead of one per job).

Tests: `apps/api/tests/employer-jobs-table.test.ts` (query parsing, tag rules), 11 new workflow checks in `scripts/e2e-workflows.mjs` (tags, filters, counts, privacy, rename, delete, access control), Playwright test "jobs table filters, counts and private tags".

## Phase 3: what was built

### Candidates (`/employer/candidates`, `app/(employer)/employer/candidates/CandidatesClient.tsx`)

| Indeed | TriMerge |
|---|---|
| Job selector "All open and paused jobs" | "Job" select: All jobs or one job (`?jobId=`) |
| Tabs: Recruiting Assistant, Find candidates, Manage candidates | Manage candidates, Find candidates (`?tab=find`); no Recruiting Assistant (AI) |
| Stage tabs with counts: New, Reviewing, Contacting, Interviewing, Rejected, Hired | All, New, Reviewed, Shortlisted, Interviewing, Not selected, Hired, with counts that follow the job, search and mark filters |
| Sort by apply date, Interest marked, Search candidates | Search (name, email, title, location, skill, job), "Your mark" filter (✓ / ? / ✗ / not marked), sort by apply date |
| Rows: name, location, applied date, job; work experience; activity ("Awaiting review · for N days"); ✓ ? ✗ | Same, with the candidate's desired role, years of experience and skills (profiles have no structured work history) |
| Candidate page | Side panel: contact details, application status (emails the candidate), private mark, resume and cover letter files, U.S. citizenship answer, skills, summary, cover letter |

**Interviewing stage:** new application status `INTERVIEWING` between Shortlisted and Hired (API enum, candidate "My applications", emails). Status emails now use readable names ("Interviewing") instead of codes.

**Private marks (✓ / ? / ✗):** `interest` on the application (`YES`, `MAYBE`, `NO`), `select: false` in the model so candidate responses never include it. Setting a mark sends no email.

**Find candidates:** for the selected job, people who applied to the employer's *other* jobs, ranked by skill, title and text overlap (same rules as the dashboard matching, no AI), top 50. Excludes people who already applied to this job, candidates hidden from talent search and inactive accounts. The side panel explains the fit score; "Invite by email" opens a pre-filled email. The jobs table has a "Matches" link per job. This covers the client feedback "when posting a job, recommend people who already applied to other postings that can fit the new job".

**Selected job and tab:** kept in component state and written to the URL with `history.replaceState`. After a direct page load with a query string, `useSearchParams` did not follow later query-only changes (and `router.replace` was reverted), so the URL is not the source of truth.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/applications/employer` | Applications across the employer's jobs: `jobId`, `status`, `interest` (`YES`, `MAYBE`, `NO`, `NONE`), `search`, `sort`, `page`, `limit` (≤50); returns `counts` per stage and the candidate summary |
| `GET /api/v1/applications/employer/find-candidates?jobId=` | Ranked matches with `match.score`, `match.matchedSkills`, `match.appliedTo` |
| `PATCH /api/v1/applications/:id/interest` | `{ "interest": "YES" \| "MAYBE" \| "NO" \| null }` |
| `PATCH /api/v1/applications/:id/status` | Accepts `INTERVIEWING` |

Search runs over at most 5,000 recent applications per request (enough for TriMerge's volume; a text index would be needed beyond that).

**Privacy fix:** `GET /api/v1/dashboard/employer/job/:jobId/candidate-matches` (not used by the website) returned every candidate profile with email and resume text and ignored the talent-search opt-out. It now follows the talent-search rules: visible, active candidates only, and only name, desired role, location, experience and skills.

Tests: 13 workflow checks (pipeline, counts, search, marks, privacy, Interviewing, find candidates, access control, legacy matches privacy) and the Playwright test "hiring stages, private marks and find candidates".

## Single company (Nov 28)

TriMerge is the only company using the platform: every employer account is a TriMerge recruiter. The company profile page was removed and the job-post page shows no company name. Gerri mentioned a possible SaaS later (see `gerri-feedback-2026-11-13.md`); multi-company support would then need a `companyId` on users, jobs and applications.

## Candidate page (Nov 28)

Clicking a candidate (list, Find candidates, notifications) opens `/employer/candidates/<applicationId>` inside the portal, like Indeed's candidate view:

- **Navigation:** "Back to candidates" plus "2 of 20" and previous / next through the page of results the recruiter came from (kept in `sessionStorage`).
- **Header:** name, desired role and experience, location, the job applied to with the date, Email and Call buttons.
- **Tabs:**
  - **Resume:** the PDF is shown in the page. It is fetched with the recruiter's token and displayed from a `blob:` URL, so `frame-src` allows `blob:`. Word files get a download button.
  - **Application:** the cover letter, the cover letter file, and the U.S. citizenship answer.
  - **Profile:** summary, skills, links.
- **Side column:** hiring stage (emails the candidate), private mark (✓ / ? / ✗), contact details, and the candidate's other applications to TriMerge jobs.
- **API:** `GET /api/v1/applications/employer/:id` (own jobs only) returns the application and `otherApplications`.

The side panel that opened over the list is removed. The shared types and controls live in `candidates/candidateShared.tsx`.
