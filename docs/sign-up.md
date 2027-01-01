# Sign up and Log in pages

Author: Ryan Naidji

`/join-now` (`apps/web/app/(authentication)/join-now/JoinNowClient.tsx`): one short card on the logo backdrop.

- **Create your account**, one sentence ("Apply to TriMerge jobs and follow your applications.").
- Full name, Email, Password ("At least 12 characters."), Confirm password. Both password fields have a show/hide button.
- "I agree to the Terms of Use and the Privacy Policy" (both linked), required.
- **Create account**, then the email verification page (`/email-sent`), then the candidate onboarding.
- "Already have an account? Log in".
- One line for recruiters: their accounts are created by invitation (`/accept-invite`).

Removed: the side panel ("Why sign up?", candidate and employer lists, bullets), the "Step 1 / 2 / 3" chips, the repeated explanations, and the "receive updates" checkbox (the API never stored it).

Errors (missing field, short password, passwords that differ, terms not accepted, or the API's message) stay on screen until the next try (WCAG 2.2.1, #32).

Tests: `e2e/tests/candidate-onboarding.spec.ts` (full sign-up), `e2e/tests/logged-in.spec.ts` (#91 password rule, candidates only), `e2e/tests/smoke.spec.ts`.

## Log in

`/login` (`apps/web/app/(authentication)/login/page.tsx`): the same card. Email, Password (with "Forgot password?" next to its label and a show/hide button), **Log in**, then "New to TriMergePRO? Create an account". After logging in, candidates go to Find jobs (or back to the onboarding if it is not finished), recruiters to their dashboard, admins to the admin dashboard; unverified accounts go to email verification.

Removed: the side panel ("Login to Get Started", candidate and employer lists), the "Welcome back" texts and the "Secure Login" badge. The error message no longer disappears after 3 seconds (WCAG 2.2.1, #32).

Tests: `e2e/tests/smoke.spec.ts` (wrong password, keyboard focus), `e2e/tests/logged-in.spec.ts` (#80 recruiter, #93 unfinished onboarding).

## "Continue with" buttons (display only)

Both cards start with **Continue with Google**, **Continue with Microsoft** (covers Outlook and Hotmail accounts), **Continue with Apple** and **Continue with LinkedIn**, each with its logo, then an "or" line above the email form (`apps/web/app/components/ui/SocialSignIn.tsx`).

There is no single sign-on behind them yet: a click shows "Continuing with Google isn't available yet. Use your email and password for now." (a status message, read by screen readers) and nothing else happens. Wiring them later needs an OAuth app with each provider (client id and secret, allowed redirect URLs), an API route per provider that creates or links the account, and the same "candidates only" rule as the email sign-up.

Test: `e2e/tests/smoke.spec.ts` ("Continue with" buttons on both pages, the message, and an accessibility check).

## Layout (side by side)

On Log in and Sign up the card is wider: the "Continue with" buttons sit on the left under "Continue with an account you already have", the email and password form on the right, with a vertical "or" line between them (`.jn-split`, `.jn-side`, `.jn-or` in `apps/web/app/styles/index.css`). Below 760 px they stack: buttons, a horizontal "or" line, then the form. The heading and the links under the card ("Log in" / "Create an account", recruiter note) span both columns.
