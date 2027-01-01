# Find jobs layout

**Author:** Ryan Naidji
**Date:** 2026-12-15

Find jobs (`/browse-jobs`, `apps/web/app/(employee)/browse-jobs/page.tsx`): a TriMerge banner on top, the filters under it, then the jobs on the left and the full job description on the right.

## Banner

A navy band in TriMerge colors with the faint logo mark (`apps/web/public/bj-backdrop.svg`), the heading **Find your next role at TriMerge** and the What / Where search (live search, "Your location"; see `docs/job-search-filters.md`).

## Filters

The filter pills sit under the banner: Pay, Distance, Job type, Experience level, Date posted, Sector, and "Clear filters" when one is on (`components/ui/FilterDropdown.tsx`, see `docs/job-search-filters.md`).

## Jobs and details (900 px and more)

- **Left:** a heading ("analyst jobs in Dayton, OH", "All jobs") with the number of jobs next to it, **Sort by** (Most relevant, Newest), then one white panel with one row per job, split by thin lines (no boxes, no colors): the title (and **Applied** when the candidate already applied), the location, then the job type and pay as small grey tags with "Posted N days ago" in the bottom-right corner. The sector is not shown in the rows (it is in the job description and the Sector filter). The selected row has a light background and a navy bar on its left. The up and down arrow keys move through the rows and show each job on the right; the row stays in view. "Load more jobs" adds the next 50. No result: "No jobs found." with **Clear search and filters**, centered on the page (the list and details columns give way to one column, `.bjx-split.is-empty`).
- **Right:** the selected job (the first one until another is picked) in a panel aligned with the top of the list, that stays in view and scrolls on its own (`components/ui/JobDetails.tsx`): title, location and type, Apply now / Log in to apply / Applied, Save job, job details, full description and benefits.

## Phones

The rows take the whole width; a row opens the job full screen (native modal `<dialog>`: focus moves into it, Escape or the close button goes back to the list). **Apply now** closes it and opens the application form. A shared link `/browse-jobs?details=<id>` opens that job.

## Test data

Titles such as "Grants Analyst 1797355373012" are created by the Playwright tests (`e2e/tests/logged-in.spec.ts` adds a run number to every job and account it creates). They are not real postings. They only appear in a local database where the tests were run.

## Links from the home page

`/browse-jobs?q=<what>&where=<where>` fills the search; `/browse-jobs?sector=<VALUE>` (a `JOB_DEPARTMENTS` value) turns the Sector filter on. Unknown sector values are ignored.
