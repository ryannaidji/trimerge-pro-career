# Job search filters and location autocomplete

**Author:** Ryan Naidji
**Date:** 2026-12-15

Browse jobs (`/browse-jobs`) has a "What / Where" search bar and six filters, like the big job boards.

## Filters

| Filter | Choices | How it works |
|---|---|---|
| Pay | $30,000+ … $150,000+ a year | Highest pay of the job (or the minimum if no maximum), turned into a yearly amount: hour × 2,080, day × 260, week × 52, month × 12. Jobs with no pay are left out when this filter is on. |
| Distance | Exact location only, within 5 / 10 / 15 / 25 / 35 / 50 / 100 miles | Straight-line distance between the job's city and the Where city. Always available: chosen with an empty Where, it uses the user's location (below). With a city and no choice, 25 miles is used. |
| Job type | Full-time, Part-time, Contract, Temporary, Internship | `employmentType` |
| Experience level | No experience needed, Entry, Mid, Senior level | New optional job field set by recruiters in the job post form (Job type step). Jobs without it are left out when the filter is on. |
| Date posted | Last 24 hours, 3, 7, 14 days | `createdAt` |
| Sector | TriMerge sectors | `department` (kept from before) |

**Where** accepts a city ("Austin, TX"), a state ("Texas" or "TX": every job in that state) or "Remote" (remote jobs). Text that is not a known US place falls back to the old "location contains" match.

## Filter menus

Each filter is a pill button under the search banner (`apps/web/app/components/ui/FilterDropdown.tsx`) instead of a native drop-down, whose open list cannot be styled. The pill turns navy and shows the chosen value when a filter is on; the menu has an "Any …" first choice to turn it off, a check mark on the current choice, and opens to the left when there is no room on the right. "Clear filters" turns them all off. Distance with an empty Where uses the browser location (see "Your location").

Keyboard: Enter, Space or the arrow keys open the menu; arrows, Home and End move; Enter or Space picks; Escape closes; Tab closes and moves on. Screen readers hear "Pay: $75,000+ a year" (WAI-ARIA select-only combobox with a listbox).

## Live search and sort

Results follow the typing: the list reloads 300 ms after the user stops typing in What or Where (Search or Enter search at once). Above the list, a heading says what is shown ("analyst jobs in Dayton, OH", "Jobs in Miami, FL", "All jobs") with **Sort by** (Most relevant, Newest). Relevance (default) puts title matches first, then skill matches, then the closest jobs when a city is searched, then the newest; date is newest first. API: `sort=relevance|date`.

## Your location

"Your location" is always the first option of the Where list. It asks the browser for the position (the browser shows its own permission prompt), then `GET /api/v1/public/locations/nearest?lat=&lng=` returns the nearest US city within 30 miles, which fills Where and runs the search. Coordinates are rounded to 3 decimals, used for that lookup only and never stored or logged. If the user refuses or no US city is near, a short message asks them to type a city. The site's `Permissions-Policy` header now allows `geolocation=(self)` (our own pages only; still blocked in frames).

## Location autocomplete

The Where box suggests US states and cities as the user types (2+ letters), biggest cities first. It follows the WAI-ARIA combobox pattern: arrow keys move, Enter picks a suggestion (it does not start the search), Escape closes.

Suggestions come from `GET /api/v1/public/locations?q=…` on our API. No request goes to a third party.

## Data

- `apps/api/src/modules/locations/us-cities.data.ts`: about 17,300 US and Puerto Rico places with 1,000+ people (name, state, latitude, longitude, population), about 600 KB. Source: [GeoNames](https://www.geonames.org/) `cities1000`, license CC BY 4.0 (attribution: GeoNames).
- `apps/api/src/modules/locations/geo.ts`: parsing ("Austin, Texas, United States", "Austin, TX 78701", "St. Petersburg, FL"), suggestions, distance in miles.
- New job columns (migration `0002_job_search_filters.sql`): `latitude`, `longitude`, `location_state` (filled from `location` whenever a job is saved) and `experience_level`. Jobs saved before this change are located once when the API starts (`backfillJobCoordinates`).

To rebuild the city list: download `https://download.geonames.org/export/dump/cities1000.zip`, keep rows with country `US` (state = admin1 code) or `PR` (state `PR`), keep the biggest place for each name and state, sort by population, and write `name<TAB>state<TAB>lat<TAB>lng<TAB>population` lines into `US_CITIES_TSV`.

## API

`GET /api/v1/public/jobs` and `GET /api/v1/jobs` accept `radius` (0–200 miles), `payMin` (yearly), `experienceLevel` and `postedWithin` (days) next to `search`, `location`, `employmentType` and `department`. Invalid values answer 400.

## Limits

- US only (and Puerto Rico). Other countries still use the text match.
- Distance is straight-line, not driving distance.
- ZIP codes are not looked up yet: "78701" alone is not recognized; "Austin, TX 78701" is.

## Tests

- `apps/api/tests/job-search-filters.test.ts`: place parsing, suggestions, distance, every filter, bad values, coordinates on save and the backfill.
- `e2e/tests/logged-in.spec.ts`: picks "Tallahassee, FL" from the suggestions with the keyboard, then checks the Distance, Date posted, Experience level and Pay filters (desktop and mobile, with axe).
