# Employer portal redesign (inspired by Indeed for Employers)

**Author:** Ryan Naidji
**Date:** 2026-11-28
**Status:** Phases 1–2 done (shell, navigation, Home and Jobs); phases 3–5 to do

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
| `/employer` | Home: welcome, key numbers, recent job activity (4 latest jobs with candidates and "awaiting review" counts), one card per section |
| `/employer/jobs/new` | "Create new": the job-post wizard, opened directly; closing it returns to `/employer/jobs` |
| `/employer/jobs` | Jobs list (former Jobs tab) with the "All jobs" sub-tab |
| `/employer/candidates` | Applicant manager (former Applications tab); `?jobId=` preselects a job |
| `/employer/talent-search` | Talent search (#41), same page as `/talent-search` |
| `/employer/interviews` | Placeholder until phase 4 |
| `/employer/analytics` | Key numbers; detailed analytics in phase 4 |
| `/employer/tools` | Cards linking to the job description assistant, talent search, company profile and settings |
| `/employer/company` | Company profile and logo (former Company tab), also in the account menu |

- Shell: `app/(employer)/employer/EmployerShell.tsx` (dark icon rail that expands to labels, top bar with "Post a job" and the account menu, `EmployerPageHeader` with pill sub-tabs). Styles: `.emp-*` in `app/styles/index.css`. On phones the rail becomes a horizontal bar at the top.
- The site navbar is hidden on `/employer/*` because the shell has its own top bar.
- `/employer-dashboard` now redirects: `?tab=applications&jobId=…` → `/employer/candidates?jobId=…`, `?tab=company` → `/employer/company`, `?new=1` → `/employer/jobs/new`, anything else → `/employer`.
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
