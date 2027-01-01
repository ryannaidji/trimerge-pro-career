# Main navigation

**Author:** Ryan Naidji
**Date:** 2026-12-15

The top bar (`apps/web/app/components/Navbar.tsx`) keeps only what people use.

| Who | Top bar |
|---|---|
| Visitor | Logo (home) · **Find jobs** · **Log in** · **Sign up** |
| Candidate | Logo (home) · **Find jobs** · **My jobs** · **Profile** · red **Log out** button |
| Admin | Logo (admin dashboard) · **Dashboard** · **Settings** · red **Log out** button |
| Recruiter | Own bar in the employer portal (unchanged) |

Removed from the top bar:
- **About** and **Contact**: already in the footer (Company: About Us, Contact Us).
- **Candidates**: it opened the sign-up page, the same as **Sign up**.
- The phone menu (hamburger) with its slogan and the "Employers / Post Job" link: recruiters are invited by TriMerge and do not sign up from the public site. Every link now fits in the bar on phones.

There is no account menu: signed-in users see a red **Log out** button at the right end of the bar (the recruiter slim bar uses it too). Candidates reach **Password and account** (`/settings`: change password, delete account) from their Profile: the "Recruiters can find you" button opens Profile settings, which links to it. Below 600 px the candidate and admin links show only their icon (magnifier, briefcase, person; dashboard, gear); their names stay for screen readers. Below 480 px the logo and the Log out button are smaller. Below 420 px visitors see Log in and Sign up only; jobs stay one tap away through the home page search and the footer.

"Find jobs" is underlined when the current page is Browse jobs (`aria-current="page"`).
