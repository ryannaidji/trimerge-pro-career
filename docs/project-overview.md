# TriMergePRO Careers — project overview

**Author:** Ryan Naidji · **Date:** 2027-01-01 · **Scope:** the state of the fork `ryannaidji/trimerge-pro-career`
(local development only; the live website and the original TriMergeTech repository are unchanged)

## 1. What the project is

TriMergePRO Careers is the careers website of **TriMerge Consulting Group, P.A.**, a government and commercial
contractor. Candidates create a profile, upload a resume and apply to jobs; TriMerge's own recruiters post jobs and
review applicants; an administrator manages users. It serves TriMerge only, not other employers.

The client's goal (Gerri, demo of Nov 13, 2026) is to **replace Indeed**: go from a job posting to a shortlist of
qualified candidates in days, so a contract can be staffed fast (for example, 6 functional analysts in Dayton, Ohio
within 3 weeks).

## 2. Technology stack

| Layer | Technology |
|---|---|
| Web | Next.js 16 (React, Tailwind), `apps/web` |
| API | Express + TypeScript, Zod validation, `apps/api` |
| Database | PostgreSQL 17 with the Drizzle ORM (migrated from MongoDB, see [postgresql-migration.md](postgresql-migration.md)) |
| Runtime | Docker Compose, local only (web :3000, API :4000, PostgreSQL :5433) |
| Email / files | Console email driver and local file storage (Mailgun and Cloudinary drivers exist, turned off) |
| AI | Swappable LLM client (Groq, Ollama, OpenRouter, OpenAI, Claude); no key configured (see [ai.md](ai.md)) |
| Tests | Jest (API), Playwright + axe (browser, desktop and mobile), Lighthouse, workflow script |
| CI/CD | GitHub Actions: tests and builds on every push; Docker images published to GitHub Container Registry from `main` |
| Original production site | Netlify (web) and Render (API) at trimergepro.com, still the previous version |

## 3. What works

- **Candidates:** sign-up, email verification, five-step onboarding wizard (resume first, with pre-fill), profile page
  (photo, resume preview, work history, phone formatting), job search with live results and filters (pay, distance,
  job type, level, date, sector), applying, saved jobs, "My jobs", password reset, account deletion.
- **Recruiters:**
  - accounts by invitation only ([employer-invitations.md](employer-invitations.md));
  - portal with a hiring pipeline (New, Reviewed, Shortlisted, Interviewing, Hired) and a candidate page with
    resume, application and profile tabs and previous / next ([employer-portal.md](employer-portal.md));
  - job-post wizard with a screening-question library ([job-posting-workflow.md](job-posting-workflow.md));
  - "Find candidates": rule-based suggestions of past applicants for a new job;
  - **AI ranking** tab (Top 5 / 10 / 20, % match): built, runs only once an LLM key is configured.
- **Administrator:** user search, suspend and reactivate, close jobs, invite recruiters.
- **Quality:** all automated checks pass on `main` (API tests, workflow checks, 135 browser tests on desktop and
  mobile Chrome with zero serious accessibility issues). Most of the defects in [issues.md](issues.md) are fixed.
- **Repository:** all work is merged into `main`, the only long-lived branch.

## 4. What is missing or not working

### Client requests not finished (from the Nov 13 demo)

| # | Request | Status |
|---|---|---|
| 1 | Screening answers | Candidates answer, but the API does not save the answers (no database column), so recruiters cannot see or filter on them. No automatic question suggestions yet. |
| 2 | Job-posting gaps | Missing: hide the address, "Other" benefit with free text, required / preferred per question; several job types at once to confirm. |
| 3 | Interview invitations and scheduling | **Next step** (email invitation, `.ics` calendar invite, self-scheduling page). |
| 4 | AI interview avatar | **Next step**. A standalone Colab prototype exists outside this repository; not connected to the site yet. |
| 5 | AI match score | Code ready, but off until an AI provider and budget are chosen. |

### Technical debt and risks

- **D21 (open):** access and refresh tokens are stored in `localStorage` (readable by a cross-site scripting bug).
  The fix (httpOnly cookies) is an architecture change that needs approval.
- The "Continue with Google / Microsoft / Apple / LinkedIn" buttons are display only.
- Nothing is deployed: email, file storage and hosting are local only. The Azure environment (resource group,
  budgets, access) is being prepared; database, container hosting and Key Vault are still to build.

### Waiting on TriMerge

- Azure access and billing.
- AI provider and monthly spending cap.
- Whether the platform becomes a product for other companies later (mentioned at $49.99/month); today it is
  TriMerge only.
- Review of the legal pages and website copy.
- Approval before any production deployment.

## 5. Scope

**Original assignment** (`INSTRUCTIONS.md`, Oct 22 – Oct 30, 2026): finish the existing platform as a launch-ready
MVP, building on the work already done rather than starting over:
1. Review the existing website and development environment.
2. Test the candidate, employer and administrator workflows.
3. Fix incomplete features and technical issues.
4. Cover security, privacy and accessibility (WCAG).
5. Add practical, low-cost AI features.
6. Deliver a prioritized launch plan with timeline and costs ([launch-plan.md](launch-plan.md)).

Constraints: no purchases, no recurring subscriptions, no major architecture change and no live deployment without
approval.

### How the scope changed over time

The scope of the project changed a lot along the way. It started as "finish and stabilize the existing MVP" and
grew, step by step, into "build TriMerge's own recruiting platform to replace Indeed". Features were added
gradually, as the client saw the platform and gave feedback:

| When | What changed |
|---|---|
| Oct 22 – 30, 2026 | Original assignment: review, fix and test the existing site; security, privacy, accessibility; low-cost AI ideas; launch plan. |
| Oct 23 | Preliminary assessment of the public website (no code access yet); access to the code requested. |
| Oct 28 – Nov 4 | Local MVP delivered: Docker stack, CI/CD, defects fixed, all five user workflows tested, legal pages, offline help assistant, rule-based resume pre-fill, talent search, job description assistant. |
| Nov 13 | Demo to the client. New goal: **replace Indeed**. New requests: screening questions on every job, AI match score with the top 5 at login, resume database with recommendations, automatic interview invitations, AI interview avatar, possibly a paid product for other employers later. |
| Nov – Dec | Recruiter portal rebuilt in phases (shell, jobs table, candidates pipeline, candidate page), job-post wizard, **TriMerge-only** decision (recruiter accounts by invitation, no company profiles), AI ranking with a swappable LLM. |
| Dec | TriMerge brand redesign, new candidate onboarding and profile, job search filters, database moved from MongoDB to PostgreSQL, Azure environment planned. |
| Jan 1, 2027 | All work merged into one branch and shared with the TriMerge team (`trimergepro-career`) for review and deployment. |

Because features were added one at a time, some parts were built differently from the original assignment (for
example employer sign-up became invitation-only), and the newest requests are the ones still planned as next steps.

## 6. Feature checklist (against `INSTRUCTIONS.md`)

Checked in the code on 2027-01-01. ✅ done · 🟡 partly done or built differently · ⏭️ next step · ❌ not done

### Candidates

| Feature | Status | Details |
|---|---|---|
| Registration and login | ✅ | Sign-up, email verification, login, forgot and change password, session expiry |
| Profile and account management | ✅ | Five-step onboarding wizard, profile (photo, phone, location, work authorization, work history), account deletion |
| Resume upload and documents | ✅ | PDF / DOCX upload, file type checked by content, private downloads, in-page preview, replace |
| Job search and filters | ✅ | Live search; pay, distance, job type, level, date posted, sector; location autocomplete |
| Job applications | 🟡 | Apply, duplicates refused, "My jobs" with real statuses; screening answers not saved yet |
| Relevant opportunities | ✅ | Recommended jobs, saved jobs |

### Employers (TriMerge recruiters)

| Feature | Status | Details |
|---|---|---|
| Registration and login | 🟡 | Built differently on purpose: accounts by admin invitation only (TriMerge-only platform), no public employer sign-up |
| Profile and company information | 🟡 | Recruiters edit their name; no company profile, since there is one company (TriMerge) |
| Create, edit and manage job postings | 🟡 | Job-post wizard, edit, close, delete, jobs table with filters, counts and private tags; missing: hide the address, "Other" benefit, required / preferred questions |
| View and manage applicants | ✅ | Pipeline (New → Hired), candidate page with resume / application / profile tabs, private marks, stage changes |
| Account features | ✅ | Settings, password, top bar with Help and Notifications |
| Interviews page | ⏭️ | Next step: the page exists and shows "coming soon" |
| Analytics page | ⏭️ | Next step: the page exists and shows "coming soon" |

### Administrator

| Feature | Status | Details |
|---|---|---|
| Admin access and dashboard | ✅ | `/admin`, admin role only |
| Manage candidates, employers and jobs | ✅ | Search, suspend / reactivate users, close jobs, invite recruiters |
| Permissions and account controls | ✅ | Role checks on every page and API route; suspended users are signed out |

### Design and user experience

| Area | Status | Details |
|---|---|---|
| Layout and navigation | ✅ | Top bar by account type, new recruiter portal |
| Mobile and tablet | ✅ | Tested at 375 and 768 px, on Pixel 7 and iPhone 14 screens, no sideways scrolling |
| Registration and login | ✅ | One-card log-in and sign-up |
| Forms and instructions | ✅ | Onboarding wizard, phone formatting, clear errors |
| Job search and applying | ✅ | Job-board layout (list and details) |
| Branding and typography | ✅ | TriMerge navy and gold, Plus Jakarta Sans |
| Error messages and notifications | ✅ | Accessible messages that stay on screen |
| Performance | 🟡 | Lighthouse 100 on 10 public pages (Nov 4, before the redesign); to measure again |

### AI in the platform

| Feature | Status | Details |
|---|---|---|
| Resume parsing and profile help | ✅ | Rule-based pre-fill in onboarding (no paid AI) |
| Job description help | ✅ | Rule-based job description assistant |
| Candidate search and skill matching | ✅ | Talent search by skill, "Find candidates" with a fit score |
| AI ranking of applicants | 🟡 | Built (Top 5 / 10 / 20, % match, summary); off until an AI provider and budget are chosen |
| Recommendations | ✅ | Jobs for candidates, past applicants for recruiters (rule-based) |
| Help assistant ("Ask TriMerge") | ✅ | Works offline from an FAQ |
| Recruiting workflow automation (interview invitations and scheduling) | ⏭️ | Next step |
| AI interview avatar | ⏭️ | Next step (Colab prototype exists outside this repository) |
| Human judgment, privacy, fairness | ✅ | Scores are advisory, no data sent outside by default, monthly spending cap |

### Security, privacy and accessibility

| Item | Status | Details |
|---|---|---|
| Authentication and permissions | ✅ | Role checks, refresh tokens revoked at log-out |
| Protection of candidate data | ✅ | Private resumes, talent-search opt-out |
| Secure file uploads and storage | 🟡 | Secure checks done; storage is local only until deployment |
| Form validation and website security | ✅ | Zod validation, security headers, secret scanning in CI |
| API keys and credentials | ✅ | [secrets.md](secrets.md) |
| Backup and recovery | 🟡 | Procedure in [backup-and-recovery.md](backup-and-recovery.md); no automatic backups until deployment |
| Accessibility | ✅ | axe (WCAG 2.1 AA) in CI on every page, keyboard focus, contrast |
| Tokens in `localStorage` (D21) | ❌ | Open risk; fix (httpOnly cookies) needs approval |
| Privacy Policy, Terms of Use, Accessibility Statement, EEO Statement | 🟡 | All four pages exist and use careers@trimergeconsulting.com; review by TriMerge still needed |

### Testing and delivery

| Item | Status | Details |
|---|---|---|
| The five user workflows | ✅ | Workflow script and browser tests |
| Desktop and mobile, several browsers | 🟡 | Chrome desktop and mobile in CI on every push (135 tests passing); Edge, Firefox and Safari last run Nov 4 |
| Demo, final report, test results, issues, security review, AI recommendations | ✅ | [demo-script.md](demo-script.md), [final-report.md](final-report.md), [testing-results.md](testing-results.md), [issues.md](issues.md), [security-review.md](security-review.md), [ai.md](ai.md) (report and test results to refresh) |
| Technical documentation | ✅ | About 30 documents in `docs/`, README, CHANGELOG |
| Launch readiness | 🟡 | [launch-plan.md](launch-plan.md); public launch waits for hosting, real email and storage, D21 and the legal review |
| Social login (Google, Microsoft, Apple, LinkedIn) | ❌ | Buttons shown, not connected |

## 7. Recommended next steps

1. Save and show screening answers, and finish the job-posting gaps (quick wins the client asked for).
2. Get the client's decision on the AI provider (Claude Haiku: a few cents per job; Groq or Ollama: free) and turn
   on the AI ranking.
3. Build the Azure environment and switch email and file storage to real providers.
4. Recruiting automation: interview invitations and scheduling, then the Interviews and Analytics pages.
5. Connect the AI interview avatar to the site.
6. Fix D21 (tokens in httpOnly cookies) before launch.
