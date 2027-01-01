# Job posting workflow

**Author:** Ryan Naidji

How an employer posts a job on TriMergePRO Careers. The flow follows the Indeed-style steps TriMerge
asked for, plus a U.S. citizenship requirement and the existing screening questions.

Code: `apps/web/app/(employer)/employer-dashboard/JobPostWizard.tsx` (wizard),
`apps/web/app/util/jobPostOptions.ts` (shared options and pay formatting),
`apps/api/src/modules/jobs/job.constants.ts` (allowed values).

## Steps

One question per screen, with **← Back** and **Continue →** on every step.

| # | Step | Required | Stored as |
|---|------|----------|-----------|
| 1 | How would you like to post your job? Use a previous job as a template / Create a brand new post | yes | (prefills the form) |
| 2 | Job title (+ department). The post is in English, in the United States | yes | `title`, `department` |
| 3 | Location type: In person, On the road, Remote, Hybrid | yes | `locationType` |
| 4 | Location: city and state; for Remote, "Are employees required to reside in a specific location?" (then state). **Is U.S. citizenship required?** | yes | `location`, `residencyRequired`, `usCitizenRequired` |
| 5 | Number of hires (at least 1) | yes | `numberOfHires` |
| 6 | Hiring timeframe: 1 to 3 days … More than 4 weeks | yes | `hiringTimeframe` |
| 7 | Job type: Contract, Part-time, Full-time, Temporary, Internship | yes | `employmentType` |
| 8 | Pay: show by Range / Starting amount / Maximum amount / Exact amount; rate per hour, day, week, month or year | yes | `payDisplay`, `payRate`, `salaryMin`, `salaryMax` |
| 9 | Benefits (17 options, multi-select) | no | `benefits` |
| 10 | Job description: summary, responsibilities, qualifications, skills. "Improve your job description" fills empty sections with a free offline draft (no AI provider) | summary | `description`, `requirements`, `skills` |
| 11 | Screening questions (work authorization, clearance, experience…) | no | `screeningQuestions` |
| 12 | Review: job details with an **Edit** link per row, editable settings, **Preview**, **Confirm** | — | `applicationSettings` |

Pay mapping: Range → `salaryMin` + `salaryMax`; Starting → `salaryMin`; Maximum → `salaryMax`;
Exact → both set to the same amount.

**Exit** at any step offers *Save as draft*, *Discard* or *Keep editing*. Drafts and published jobs
reopen in the same wizard from the dashboard (the first step is skipped when editing).

## Review settings

| Setting | Values | Effect |
|---------|--------|--------|
| Application method | Apply on TriMergePRO Careers / Receive by email | Email: the job shows **Apply by email** (mailto) and the API refuses on-site applications |
| Require resume | Yes / No | Yes: the API refuses an application without an uploaded resume or a profile resume |
| Application updates | email (optional) | Stored for application notifications |
| Accommodations requests | contact text (optional) | Shown on the job post |
| Fair chance hiring | on / off | "Fair chance employer" badge on the job post |
| Background check | on / off | "Background check required" badge on the job post |

## U.S. citizenship requirement

When the employer answers **Yes** on the Location step:

- the job post shows a **U.S. citizenship required** badge;
- the application wizard asks every candidate **"Are you a U.S. citizen?"** (Yes/No, required);
- a **No** answer stops the application in the browser, and the API enforces it too
  (`400` when the answer is missing, `403` when it is No). The answer is stored on the application
  as `isUsCitizen`.

Employers should only require citizenship when a contract or law calls for it (for example, a
security clearance); the wizard reminds them of this.

## Compatibility

All new fields are optional in the API, so jobs created before this change keep working. Jobs
without a resume setting still require a resume in the application wizard, as before.

## Known limits

- Screening-question answers are sent by the application wizard but not yet stored by the API
  (this was already the case before this change).
- "Application updates" is stored but no notification email uses it yet.

## Where the wizard opens

The wizard is a page inside the employer portal, so the side menu and top bar stay visible (Indeed pattern): `/employer/jobs/new` creates a post (template or brand new), `/employer/jobs/<id>/edit` edits a job or finishes a draft. Pages: `app/(employer)/employer/jobs/JobPostPage.tsx`. Exit (save as draft or discard) and save both return to `/employer/jobs`.
