# TriMerge brand redesign

**Author:** Ryan Naidji
**Date:** 2026-12-10

## Why

TriMergePRO Careers is the careers site of TriMerge only: the TriMerge HR team posts TriMerge openings, people
apply directly, and TriMerge recruiters review every application together (instead of working only from Indeed,
LinkedIn and email). It is not a job board for other companies.

The platform copies Indeed's features (job search, job posts, candidate management), but its look was too close to Indeed:
the dark grey icon rail and grey pill tabs in the employer portal, the blue buttons, the full-photo hero with a
"Job title, keywords, or company" / "City, state, zip code, or remote" bar, and the job cards. This redesign keeps every
feature and every route, and gives the site its own TriMerge identity.

## Visual identity

| Token (`app/styles/index.css`) | Value | Use |
|---|---|---|
| `--tp-navy` | `#0b1f44` | Sidebar, hero band, secondary buttons, monograms |
| `--tp-primary` | `#1b3f8b` | Links, focus outline, hover states |
| `--tp-gold` | `#f5b301` | Main call to action (navy text on gold), active markers, badges |
| `--tp-gold-dark` | `#855600` | Small gold labels ("kickers") on light backgrounds (contrast 5.8:1) |
| `--tp-bg` | `#f6f5f1` | Warm page background (replaces the cold blue-grey) |
| `--tp-muted` | `#5b6475` | Secondary text (4.5:1 or more on every background) |
| `--tp-radius` | `14px` | Cards |

- Colors come from the TriMerge logo (navy blue and gold).
- Typeface: **Plus Jakarta Sans** (was Manrope), loaded with `next/font/google` in `app/layout.tsx`.
- Buttons: `.tp-btn-primary` is gold with navy text; `.tp-btn-secondary` is solid navy.
- Hard-coded blues in the pages (`#1d4ed8`, `#2563eb`, `#3c64dc`…) were replaced with the brand navy.

## What changed per area

### Public site
- **Home hero** (`app/page.tsx`): the original full-photo hero is kept (a new hero was tried and dropped on
  2026-12-10). Only its search placeholders changed ("Role, skill or keyword", "City, state or Remote") and the
  Search button is gold. The texts below the hero now say that every role is a TriMerge opening.
- **Browse jobs** (`app/(employee)/browse-jobs/page.tsx`), new layout:
  - "Open roles at TriMerge" header with a count pill;
  - a **filter column** on the left ("Find your role": keyword, location, sector, employment type, "Clear
    filters", and a note that TriMerge recruiters review every application), sticky while scrolling;
  - the **job cards in a grid** on the right, scrolling with the page (no inner scroll box);
  - the **job details in a slide-over panel** from the right, over a dark backdrop. It closes with the close
    button, Escape or a click outside, and fills the screen on phones.
  - Styles: `.bj-header`, `.bj-layout`, `.bj-filters`, `.bj-field`, `.bj-grid`, `.bj-detail-backdrop`, `.bj-detail`.
  - Before, the list and the details sat side by side like on Indeed.
- **Job cards** (`app/components/ui/JobCard.tsx`): navy monogram of the sector (e.g. "TD" for Technology & Digital
  Solutions), small "New" and "Top match" badges, sector and location. The card can now be opened with the keyboard
  (Tab, then Enter or Space). Styles: `.jb-*`.
- **For TriMerge recruiters** (`app/(main)/employers/page.tsx`): rewritten for TriMerge only (invitation-only
  recruiter accounts, one place for every TriMerge opening, candidates apply directly, shared hiring pipeline,
  advisory AI ranking, searchable past applicants). It no longer reads like a product sold to other companies.

### Employer portal
- **Shell** (`app/(employer)/employer/EmployerShell.tsx`) — *replaced by a top navigation bar, see `docs/employer-portal.md`*: a navy sidebar, always labeled, replaces the grey icon
  rail. It holds the logo, a gold "Create a job post" button, the "Recruiting" links with a gold marker on the
  active page, and the signed-in recruiter at the bottom. On phones it becomes a horizontal icon bar (unchanged
  behavior).
- **Top bar**: "TriMerge recruiting · <section>" and "Welcome back, <first name>", rounded Help and Notifications
  buttons, an account button with the recruiter's initials, and a navy "Ask TriMerge" button.
- **Page headers**: large title with the page action on the same line, and underlined sub-tabs with a gold marker
  (replaces the grey pills).
- **Employer home** (`app/(employer)/employer/EmployerHome.tsx`), new layout:
  - greeting with the two main actions ("Review candidates", "Post a job");
  - **four key numbers** (open jobs, awaiting review, interviewing, applications in total), each a link;
  - **"Awaiting your review"**: the five newest applications still to review, with a Review button each;
  - **"Recent job posts"**: the five newest posts with candidates and new applications;
  - **"Shortcuts"** column (Talent search, Interviews, Analytics, Tools).
  - Before, the page showed recent job cards then six large section cards. Styles: `.eh-*`.
- **Tables and lists**: uppercase table headings on a warm background, darker job and candidate names (no
  underline until hover), gold "Awaiting review" badges, square skill tags, and the ✓ / ? / ✗ marks grouped in a
  rounded control.

## TriMerge-only wording

Texts that described a platform for "your company" or "teams of every size" now speak of TriMerge: the home page
sections, the employer portal description, the Settings page note for recruiters and the employer home shortcuts.

## Accessibility

- All new text colors pass WCAG AA (checked by the axe tests in `e2e/tests/logged-in.spec.ts`).
- `.tp-card` and `.tp-card-soft` now use `position: relative`. The cards previously had `backdrop-filter`, which
  also contained absolutely positioned children; without it, the hidden `.sr-only` labels inside the admin tables
  made the page wider than a phone screen.
- The admin page grid uses `minmax(0, 1fr)` so wide tables scroll inside their card.

## Screenshots

Before and after screenshots (desktop 1440 × 900 and mobile 390 × 844) are kept outside the repository, in
`WEBSITE/screenshots/redesign-2026-12-10/` (`before/`, `desktop/`, `mobile/`).

## Tests

- `e2e/tests/logged-in.spec.ts` uses the new placeholder "Role, skill or keyword" and the "N open roles" count.
- Browser test suite: 118 tests pass against the Docker stack ("load more reaches every job" can time out when the whole suite runs in parallel, because other tests keep posting jobs; it passes on its own).
