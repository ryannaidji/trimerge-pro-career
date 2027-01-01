# Home page

Author: Ryan Naidji

The home page (`apps/web/app/page.tsx`) uses the same look as Find jobs.

## Banner

- Navy banner with the TriMerge logo pattern (`.bjx-hero`, `public/bj-backdrop.svg`).
- Heading "Find your next career opportunity" and a short line about TriMerge roles.
- Search: "Role, skill or keyword" and "City, state or Remote" (same `bj-search` box as Find jobs). **Search** opens `/browse-jobs?q=…&where=…`.
- Popular searches are links to `/browse-jobs?q=<term>` (only the first six on phones).
- The team photo (`public/Sector-Images/Professionals.jpg`, 1200x627) is large again, as before: it takes the full page width inside the banner and is shown whole at its own ratio (width 100%, height auto), never cropped. From 1100 px the heading, search and popular searches sit over it, on a navy shade; on smaller screens they sit under it, where there is not enough room on the photo.

## Below the banner

On the logo backdrop (`.tp-backdrop`), in plain white panels with thin separators:

- **How it works:** three numbered steps (side by side from 900 px), then **Create your profile** and **Browse all jobs**.
- **Explore jobs by sector:** all 12 sectors in one list (two columns from 900 px), each with a small picture and example roles. A row opens `/browse-jobs?sector=<VALUE>`, which turns the Sector filter on.
- **Why TriMergePRO Careers:** short text, a link to create a profile, and the illustration.

Styles: `.hm-*` in `apps/web/app/styles/index.css`. The old `.tp-hero-*` and `.tp-sector-*` rules were removed.

## Tests

`e2e/tests/logged-in.spec.ts`, "visitor: home page search, popular searches and sector links": the hero photo keeps its own ratio, the page passes axe (WCAG 2.1 AA) with no sideways scrolling, a popular search opens Find jobs with that search, and a sector opens Find jobs with the Sector filter on.
