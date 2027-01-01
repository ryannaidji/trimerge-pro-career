# Simplified candidate pages

**Author:** Ryan Naidji
**Date:** 2026-12-15

## Why

The candidate pages had too much text that added nothing (kickers, taglines, explanations, counters) and too many places to look. The rule now: show only what the candidate needs to act, and remove the rest.

## What changed

| Page | Before | Now |
|---|---|---|
| Browse jobs (`/browse-jobs`) | Title and count header; keyword, location, sector and type in a left column with a note | Centered "What / Where" search bar with a **Find jobs** button at the top, like the big job boards. Filters and the job count below (see `docs/job-search-filters.md`). Jobs are listed on the left with their details on the right (see `docs/browse-jobs-layout.md`). The search runs when the form is submitted, not on every key. |
| My jobs (`/applications`) | Dark banner, three number tiles, "Active" and "Past" sections | Five tabs: **Saved, Invitations, Applied, Interviews, Archived**. Each is a plain list. No numbers. The tab is kept in the address (`?tab=saved`). |
| Saved jobs (`/saved-jobs`) | Own page | Redirects to `/applications?tab=saved`. |
| Recommended jobs (`/recommended-jobs`) | Own page | Turned off for now; redirects to `/browse-jobs`. |
| Profile (`/profile`) | One long form with every field | An "About you" card, then five tabs (Resume, Contact, Preferences, Experience, Account). Every value has its own **Edit**. See "Profile page" below. |
| Onboarding (`/personal-information`) | Intro paragraph and hints on every step | Step titles only, shorter labels. **Finish** goes straight to Browse jobs; `/personal-information/registration-complete` redirects there. |
| Account menu | My applications, Recommended jobs, Saved jobs, My profile, Settings | No menu: My jobs and Profile are in the top bar with a red Log out button; Settings became the Account section of Profile (`docs/navigation.md`) |

## Tabs in My jobs

| Tab | Content |
|---|---|
| Saved | Bookmarked jobs (`GET /api/v1/bookmarks/my-bookmarks`) with an unsave button |
| Invitations | Empty for now: recruiters still invite by email. A real "invite to apply" needs a new table and API. |
| Applied | Applications that are Submitted, Viewed by recruiter or Shortlisted |
| Interviews | Applications at the Interviewing stage |
| Archived | Not selected, Offer, or the job is closed |

The tabs follow the WAI-ARIA tabs pattern (arrow keys move between tabs).

## Tests

`e2e/tests/logged-in.spec.ts` covers the new search bar and filters, the My jobs tabs, the Saved tab (and the `/saved-jobs` redirect), the `/recommended-jobs` redirect, and editing the profile section by section. `e2e/tests/candidate-onboarding.spec.ts` checks that Finish lands on Browse jobs and that the profile summary shows the saved values. All run on desktop and mobile with axe checks.

## My jobs design

- Same faint logo backdrop as Find jobs (`.tp-backdrop`, `apps/web/public/bj-backdrop.svg`).
- The five tabs are one white bar split into five equal parts, so they always fit the screen (smaller text on phones) and never scroll sideways. The selected tab is filled in navy.
- Each job is a white card with its title, location and date, and a colored status badge: blue while in progress (Applied, Viewed by recruiter), amber for an interview, green for good news (Shortlisted, Offer), gray when closed (Not selected, Job closed).
- Empty tabs show a dashed card with a short message, plus **Find jobs** on Saved and Applied.

## Profile page

Author: Ryan Naidji

`apps/web/app/(employee)/profile/page.tsx`, laid out like the big job boards, in TriMerge colors. Same logo backdrop as Find jobs and My jobs.

**Header** (centered)
- Profile photo, or the initials when there is none. The camera button adds or changes the photo. JPG, PNG or WebP up to 2 MB, checked from the file bytes. Photos are private files: only the candidate, recruiters who received one of their applications, and admins can open them (`/api/v1/files/profile-photos/...`). Replacing or removing a photo, or deleting the account, deletes the file.
- Name, with a pencil that opens **About you**; title; "City, ST, Country"; phone • email.
- **Recruiters can find you** (green) / **Recruiters can't find you** (orange): opens **Profile settings**, two choices (appear in recruiter searches, or only for the jobs you apply to), the privacy policy, **Password and account** (`/settings`: change password, delete account) and Save.

**About you** (window, one Save): profile photo (change, remove); contact information (first name *, last name *, title, phone with country code, **Show my number to recruiters**, LinkedIn, website); location (country *, location * as "City, ST"; recruiters do not see the street address or ZIP code); work authorization (+ to add: authorized to work in the US, needs visa sponsorship). When "Show my number" is off, the phone is hidden from every recruiter view (applicant details, pipeline, candidate profile).

**Tabs** (`?tab=` keeps the open tab)
- **Resume**: the resume card (file name, upload date, "…" menu with Download and Replace) with a preview of the top of the first page; clicking it opens the whole resume in a window. PDFs are drawn page by page with PDF.js (`components/ui/PdfPreview.tsx`), so there is no viewer toolbar in any browser; Word files show a message. Below: **Work experience** (add, edit or remove one job at a time) and **Qualifications** (years of experience, education, clearance, skills, summary; each line has its own Edit).
- **Preferences**: "Recruiters can see these preferences.", then Job titles (several, as tags), Minimum base pay, Commute (on-site, hybrid), Remote, Job types, Work schedule, Work areas (TriMerge sectors), Relocation. Each shows a pencil when set and + when empty, and opens its own small form. Then **Availability**: "I'm available to start immediately", a switch saved at once.

Phone numbers (`app/util/phone.ts`, libphonenumber-js): stored in international form (`+17867981255`), shown formatted everywhere (`+1 (786) 798-1255` in the US and Canada, `+33 6 12 34 56 78` in France: profile header, onboarding review, recruiter candidate page), and formatted while typed (`(786) 798-1255`) in About you and the onboarding. A number that is not valid for the chosen country code is refused with "Enter a valid phone number for the selected country code."

Windows use `components/ui/Dialog.tsx` (native `<dialog>`: focus stays inside, Escape and the close button close it).

Not included on purpose: blocking employers (TriMerge is the only employer) and hiding contact details inside the resume file (the app cannot edit PDFs).

**Data** (migrations `0003_profile_tabs.sql`, `0004_phone_visible.sql`): `candidate_profiles.desired_job_titles`, `work_schedules`, `work_areas`, `experiences` (JSON list), `phone_visible`; the photo is `users.avatar_url`. The single fields read by talent search, AI matching and recruiter views follow the lists: `job_title_or_desired_role` is the first desired title, `recent_job_title` / `recent_employer` the current (else first) job of the history. Older profiles show their onboarding title and most recent job until the lists are saved.

**API**: `PUT /api/v1/candidates/me` also accepts `firstName`, `lastName`, `headline`, `phoneVisible`, `portfolioUrl`, `desiredJobTitles`, `workSchedules`, `workAreas`, `experiences`; `POST /api/v1/candidates/me/photo` (multipart field `photo`) and `DELETE /api/v1/candidates/me/photo`.

**Tests**: `apps/api/tests/candidate-onboarding.test.ts` (names, lists, work history, photo access, phone visibility); `e2e/tests/logged-in.spec.ts` ("profile header, work history and availability", #50, #57) and `e2e/tests/candidate-onboarding.spec.ts` (resume preview).

