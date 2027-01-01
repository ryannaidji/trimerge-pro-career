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
| 3 | Interview invitations and scheduling | Not built (email invitation, `.ics` calendar invite, self-scheduling page). |
| 4 | AI interview avatar | Only a standalone Colab prototype, outside this repository; not connected to the site. |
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

**Original assignment:**
1. Review the existing website and development environment.
2. Test the candidate, employer and administrator workflows.
3. Fix incomplete features and technical issues.
4. Cover security, privacy and accessibility (WCAG).
5. Add practical, low-cost AI features.
6. Deliver a prioritized launch plan with timeline and costs ([launch-plan.md](launch-plan.md)).

Constraints: no purchases, no recurring subscriptions, no major architecture change and no live deployment without
approval.

**Extended by the client (Nov 13, 2026):** an Indeed replacement, with screening questions on every job, an AI
match score with the top 5 visible at login, a resume database with recommendations, automatic interview
invitations, and an AI avatar for first-round interviews. Possibly a paid product for other employers later.

## 6. Recommended next steps

1. Save and show screening answers, and finish the job-posting gaps (quick wins the client asked for).
2. Get the client's decision on the AI provider (Claude Haiku: a few cents per job; Groq or Ollama: free) and turn
   on the AI ranking.
3. Build the Azure environment and switch email and file storage to real providers.
4. Build interview invitations and scheduling, then connect the AI avatar.
5. Fix D21 (tokens in httpOnly cookies) before launch.
