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
3. Deploy on Azure: GitHub Container Registry, Azure services, emails, LLM and admin access (details in section 8).
4. Recruiting automation: interview invitations and scheduling, then the Interviews and Analytics pages.
5. Connect the AI interview avatar to the site.
6. Fix D21 (tokens in httpOnly cookies) before launch.

## 8. Deployment plan on Azure (next steps)

Target: everything in TriMerge's Azure subscription, resource group `rg-trimerge-careers`, region East US 2, budget
alert at $50 per month (estimate: about $21 to $37 per month). Access is already planned in the Azure setup session
(Dec 11, 2026): Gerri stays Owner; Ryan is Contributor on the resource group only.

### 8.1 GitHub Container Registry (Docker images)

The CD workflow (`.github/workflows/cd.yml`) already builds two images, `trimerge-api` and `trimerge-web`, and
publishes them to GitHub Container Registry (`ghcr.io/<owner>/trimerge-api`, `ghcr.io/<owner>/trimerge-web`).
To set it up on the TriMergeTech repository:

1. **Organization settings > Actions > General > Workflow permissions:** allow "Read and write permissions", so
   the workflow's `GITHUB_TOKEN` can publish packages.
2. **Trigger:** CD runs on pushes to `main` and on version tags (`v1.0.0`). Once the branch `trimergepro-career`
   is approved, merge it into the branch TriMerge uses for production (or add it to the `on.push.branches` list),
   then tag releases.
3. **Repository variables** (Settings > Secrets and variables > Actions > Variables), read at build time by the
   website image. Without them the image falls back to the old Render and Netlify addresses:
   - `NEXT_PUBLIC_API_URL` = the API's public address (for example `https://api.careers.trimergeconsulting.com`)
   - `NEXT_PUBLIC_SITE_URL` = the website's public address (for example `https://careers.trimergeconsulting.com`)
4. **Package visibility:** keep the packages **private** (Organization > Packages > Package settings) and link
   them to the repository.
5. **Pull access for Azure:** create a GitHub token (fine-grained, or classic with `read:packages` only) owned by
   a TriMerge service account, store it in Key Vault, and give it to Container Apps as registry credentials
   for `ghcr.io`.

GitHub Container Registry is free for this use. It replaces the Azure Container Registry (Basic, about $5 per
month) planned in December; Azure Container Registry stays an option if TriMerge prefers to keep everything in
Azure (then add the `AcrPull` role to the apps' managed identities).

### 8.2 Azure services to create

| Service | Use | Tier (start) |
|---|---|---|
| Azure Container Apps (environment + 2 apps: `api`, `web`) | Runs the two Docker images, HTTPS, scaling | Consumption |
| Azure Database for PostgreSQL – Flexible Server | The database (PostgreSQL 17) | Burstable B1ms, automatic backups (7 days) |
| Azure Storage account (Blob Storage) | Resumes and profile photos, private container | Standard LRS, Hot |
| Azure Key Vault | Secrets (database password, JWT secrets, GitHub pull token, email and LLM keys) | Standard |
| Azure Communication Services + Email Communication Services | Sending emails (see 8.4) | Pay per email |
| Azure OpenAI in Azure AI Foundry | LLM for the AI ranking (see 8.5) | Pay per token, small model |
| Log Analytics workspace + Application Insights | Logs, errors, alerts | Pay per GB, low volume |
| Microsoft Entra ID | Access for TriMerge people to the Azure portal (see 8.6) | Included |
| Cost Management budget | Email alerts at 50 %, 80 %, 100 % | Free |

Resource providers to register once by the subscription Owner: `Microsoft.App`, `Microsoft.DBforPostgreSQL`,
`Microsoft.Storage`, `Microsoft.KeyVault`, `Microsoft.Communication`, `Microsoft.CognitiveServices`,
`Microsoft.OperationalInsights`, `Microsoft.Insights` (plus `Microsoft.ContainerRegistry` if ACR is used).

### 8.3 Configuration to do

**Code changes before the first deployment**

| Change | Why |
|---|---|
| New `STORAGE_DRIVER=azure` (Blob Storage) in `apps/api/src/lib/storage.ts` | Files on the container's disk are lost at each restart; today only `local` and `cloudinary` exist |
| New `MAIL_DRIVER=azure` (Azure Communication Services Email) | Today only `console` and `mailgun` exist (see 8.4) |
| Check that `LLM_PROVIDER=custom` works with the Azure OpenAI endpoint | See 8.5 |
| Optional: add a deploy job to `cd.yml` (update the Container Apps to the new image tag) | Deployments without manual steps |

**Environment variables of the `api` app** (secrets come from Key Vault, read through the app's managed identity
with the `Key Vault Secrets User` role):

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection string with `sslmode=require` (secret) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two long random values (secrets) |
| `CORS_ORIGIN` | The website's HTTPS address only |
| `PUBLIC_API_URL`, `WEB_APP_URL` | The API's and website's public addresses |
| `MAIL_DRIVER` and email settings | See 8.4 |
| `STORAGE_DRIVER` and Blob settings | `azure`, storage account name, container name |
| `AI_MATCHING_ENABLED`, `LLM_*`, `AI_MATCHING_MONTHLY_LIMIT` | See 8.5 |

**Other settings**

- PostgreSQL: allow connections only from the Container Apps environment (private network or firewall rule),
  TLS required, a database user for the app that is not the server administrator. The API applies the SQL
  migrations by itself at startup.
- Blob Storage: private container `resumes`, no public access; the `api` app gets the `Storage Blob Data
  Contributor` role through its managed identity (no key stored).
- Domain and HTTPS: DNS records for the website and the API (for example `careers.` and `api.careers.` under
  TriMerge's domain), managed certificates in Container Apps. Needs TriMerge's domain registrar access.
- Backups: PostgreSQL automatic backups (check the restore once), Blob soft delete, steps in
  [backup-and-recovery.md](backup-and-recovery.md).
- Monitoring: Container Apps logs to Log Analytics, an alert when the API returns errors or restarts.

### 8.4 How emails will be sent with Azure

Emails sent by the platform: email verification codes, password reset codes, recruiter invitations, and later
interview invitations.

1. Create an **Email Communication Services** resource and add a **custom domain** (for example
   `careers.trimergeconsulting.com`, or TriMerge's main domain).
2. Prove TriMerge owns the domain and protect it against spoofing: add the TXT, **SPF**, **DKIM** (two CNAME
   records) and a **DMARC** record that Azure shows, in TriMerge's DNS.
3. Create the sender address, for example `careers@trimergeconsulting.com` (the address used on every page of the
   site) or `no-reply@careers.trimergeconsulting.com`.
4. Connect the email domain to an **Azure Communication Services** resource.
5. In the API, add the `azure` email driver using the `@azure/communication-email` package, authenticated with the
   API's managed identity (or the connection string kept in Key Vault). Settings: `MAIL_DRIVER=azure`, the
   endpoint, and the sender address.
6. Test: sign-up code, password reset and recruiter invitation reach Gmail and Outlook inboxes (not spam).

Cost: pay per email sent (a fraction of a cent each; check current Azure pricing). Mailgun stays possible as an
alternative: its driver already exists (`MAIL_DRIVER=mailgun`). Azure blocks outgoing SMTP on port 25, so an API
(ACS or Mailgun) is the way to send.

### 8.5 How LLMs will be used in Azure for the AI ranking of candidates

The AI ranking is already built (Candidates > AI ranking: Top 5 / 10 / 20, % match, requirements met and
missing, short summary). It only needs an LLM.

1. In **Azure AI Foundry**, create an Azure OpenAI resource in East US 2 and **deploy a small model** (for
   example a "mini" GPT model; Claude models are also offered in Azure AI Foundry). The deployment name is the
   model name the API uses.
2. Connect the API through the existing swappable client (`apps/api/src/modules/ai-matching/llm-client.ts`),
   which speaks the OpenAI-compatible API:
   - `AI_MATCHING_ENABLED=true`
   - `LLM_PROVIDER=custom`
   - `LLM_BASE_URL=https://<resource>.openai.azure.com/openai/v1/`
   - `LLM_MODEL=<deployment name>`
   - `LLM_API_KEY` = the resource key, kept in Key Vault (later: managed identity without a key)
   - `AI_MATCHING_MONTHLY_LIMIT` = the monthly number of evaluations allowed (default 500)
3. How a ranking works: a recruiter opens a job and clicks "Score applicants". For each applicant the API sends
   the job description, the resume text and the screening answers, and gets back a score from 0 to 100,
   requirements met and missing, and a short explanation. Results are saved, so each resume is scored once per
   job.
4. Safeguards already in place: the score is **advisory** (a person decides), a monthly cap, no call when AI is
   turned off, errors saved on the application instead of blocking the page.
5. Why Azure: the data stays in TriMerge's own Azure subscription; Azure OpenAI does not use customers' prompts
   to train models, and the cost appears on the same Azure bill and budget alerts.
6. Before launch: mention automated resume analysis in the Privacy Policy, test the scores on sample jobs, and
   check them for bias (location, gaps, age).

Cost: a few cents per job with a small model (about 3,500 tokens in and 300 out per applicant).

### 8.6 How TriMerge administrators will get admin access

**On the website (admin role in the platform)**

1. **First admin:** after the first deployment, run the existing script once inside the `api` container
   (`node dist/scripts/create-admin.js`, with `ADMIN_EMAIL` and a temporary `ADMIN_PASSWORD` of 12 characters
   or more), for example with `az containerapp exec` or a one-off Container Apps job. The password is given to
   the person privately, and they change it at first login (Settings > Change password).
2. **Other admins:** same script for each person, or a small addition so an admin can invite another admin from
   the "Recruiter invitations" tab (today invitations create recruiter accounts only).
3. **Recruiters:** admins invite them from `/admin` > Recruiter invitations (already built).
4. **Removing access:** suspend the account in `/admin` (the person is signed out).
5. **Recommended before launch:** two-step sign-in (MFA) for admin accounts, and named accounts only (no shared
   admin password), as asked in the assignment.

**On Azure (managing the infrastructure)**

| Who | Azure role | Scope |
|---|---|---|
| Gerri (business owner) | Owner | Subscription |
| TriMerge IT / technical admin | Contributor | Resource group `rg-trimerge-careers` |
| Developers (Ryan, interns) | Contributor + limited Role Based Access Control Administrator | Resource group only |
| People who only follow costs | Cost Management Reader | Subscription |
| People who only read logs | Reader + Log Analytics Reader | Resource group |

Each person uses their own Microsoft Entra ID account with two-step sign-in; access is removed in one click
(Access control (IAM) > Role assignments > Remove).

**On GitHub:** TriMerge admins are owners of the TriMergeTech organization; developers get "Write" on the
repository; branch protection on the production branch (pull requests and passing checks required).

### 8.7 Order of work

1. GitHub: workflow permissions, repository variables, private packages, pull token (8.1).
2. Code: Blob Storage and Azure email drivers, tests (8.3, 8.4).
3. Azure: PostgreSQL, Storage, Key Vault, Log Analytics, Container Apps environment (8.2).
4. Deploy `api` then `web`, create the first admin (8.6), test the five user workflows on the live address.
5. Email domain (DNS) and custom domain with HTTPS.
6. Azure OpenAI deployment and AI ranking turned on after TriMerge approves the budget (8.5).
