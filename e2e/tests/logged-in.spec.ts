// Logged-in pages for each role, checked in a real browser with axe accessibility rules (#24, #36).
// Accounts are created through the API; verification codes are read from the API logs
// (console email driver), so this needs the local Docker stack.
// Author: Ryan Naidji
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const API = process.env.API_URL || 'http://localhost:4000';
const run = Date.now();
const password = 'Str0ng-Passw0rd!';
const employer = { email: `pw.employer.${run}@example.test`, name: `Pat Employer${run}` };
const candidate = { email: `pw.candidate.${run}@example.test`, name: `Robin Candidate${run}` };
const admin = { email: process.env.ADMIN_EMAIL || 'admin@trimerge.local', password: process.env.ADMIN_PASSWORD || 'Admin-Local-2026!' };
const jobTitle = `Grants Analyst ${run}`;
const cityJob = `Emergency Planner ${run}`;
const closeJob = `Closing Soon ${run}`;

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}, attempt = 1): Promise<{ status: number; data: any }> {
  // Retry once on a network error (Docker on Windows occasionally drops a connection)
  const res = await fetch(`${API}${path}`, {
    method: init.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  }).catch((err) => {
    if (attempt < 2) return null;
    throw err;
  });
  if (!res) return api(path, init, attempt + 1);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function readOtp(email: string) {
  const logs = execSync('docker compose logs api --no-color --tail 600', { encoding: 'utf8', cwd: '..' });
  return logs.split('[email:console]').filter((b) => b.includes(`To: ${email}`)).at(-1)?.match(/code is: (\d+)/)?.[1];
}

async function signUp(email: string, fullName: string, role: 'Candidate') {
  await api('/api/v1/onboarding/register', { method: 'POST', body: { fullName, email, password, confirmPassword: password, role, agreeToTerms: true } });
  await api('/api/v1/onboarding/verify-email', { method: 'POST', body: { email, otp: readOtp(email) } });
  return (await api('/api/v1/auth/login', { method: 'POST', body: { email, password } })).data;
}

const sessions: Record<string, { accessToken: string; refreshToken?: string; user: Record<string, unknown> }> = {};

// Employer accounts are TriMerge recruiters created by invitation (admin invites, the recruiter accepts)
async function inviteRecruiter(email: string, fullName: string, adminToken: string) {
  const inv = await api('/api/v1/invitations', { method: 'POST', token: adminToken, body: { email } });
  const token = new URL(inv.data.inviteUrl).searchParams.get('token');
  return (await api('/api/v1/invitations/accept', { method: 'POST', body: { token, fullName, password, confirmPassword: password, agreeToTerms: true } })).data;
}

// One admin login shared by every test worker for 10 minutes: logins are rate limited (10 per 15 minutes
// per IP and email), and each worker runs this setup. Cached outside the repository.
async function adminSession() {
  const file = path.join(os.tmpdir(), 'trimerge-e2e-admin-session.json');
  try {
    const cached = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - cached.at < 10 * 60_000 && cached.session?.accessToken) return cached.session;
  } catch { /* no cache yet */ }
  const session = (await api('/api/v1/auth/login', { method: 'POST', body: { email: admin.email, password: admin.password } })).data;
  if (!session?.accessToken) throw new Error(`Admin login failed: ${JSON.stringify(session)}`);
  fs.writeFileSync(file, JSON.stringify({ at: Date.now(), session }));
  return session;
}

test.beforeAll(async () => {
  sessions.admin = await adminSession();
  const emp = await inviteRecruiter(employer.email, employer.name, sessions.admin.accessToken);
  const job = await api('/api/v1/jobs', { method: 'POST', token: emp.accessToken, body: { title: jobTitle, description: 'Manage federal and state grant reporting.', department: 'OPERATIONS', employmentType: 'FULL_TIME', status: 'OPEN', skills: ['Grants Management', 'Excel'], location: 'Orlando, FL' } });
  const jobId = job.data?.job?.id || job.data?.job?._id || job.data?.id;
  await api('/api/v1/jobs', { method: 'POST', token: emp.accessToken, body: { title: cityJob, description: 'Coordinate emergency planning.', department: 'EMERGENCY_MANAGEMENT', employmentType: 'CONTRACT', status: 'OPEN', skills: ['FEMA'], location: 'Tallahassee, Florida, United States' } });
  await api('/api/v1/jobs', { method: 'POST', token: emp.accessToken, body: { title: closeJob, description: 'A posting to close.', department: 'OPERATIONS', employmentType: 'FULL_TIME', status: 'OPEN', skills: ['Excel'], location: 'Miami, Florida, United States' } });

  const cand = await signUp(candidate.email, candidate.name, 'Candidate');
  await api('/api/v1/onboarding/candidate/step-2', { method: 'POST', token: cand.accessToken, body: { location: 'Orlando, FL', jobTitleOrDesiredRole: 'Grants Analyst', yearsOfExperience: '6-8' } });
  await api('/api/v1/onboarding/candidate/step-3', { method: 'POST', token: cand.accessToken, body: { skills: ['Grants Management', 'Excel'], professionalSummary: 'Grants analyst for county programs.' } });
  await api('/api/v1/applications', { method: 'POST', token: cand.accessToken, body: { jobId, coverLetter: 'Interested in this role.' } });

  // Log in again so the stored user reflects the completed onboarding
  sessions.employer = (await api('/api/v1/auth/login', { method: 'POST', body: { email: employer.email, password } })).data;
  sessions.candidate = (await api('/api/v1/auth/login', { method: 'POST', body: { email: candidate.email, password } })).data;
});

async function signIn(page: Page, role: string) {
  const s = sessions[role];
  await page.goto('/');
  await page.evaluate((session) => {
    localStorage.setItem('tm_token', session.accessToken);
    if (session.refreshToken) localStorage.setItem('tm_refresh', session.refreshToken);
    localStorage.setItem('tm_user', JSON.stringify(session.user));
  }, s);
}

// Find jobs filter pills (FilterDropdown): open the menu and pick an option
async function pickFilter(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: new RegExp(`^${label}`) }).click();
  await page.getByRole('listbox', { name: label }).getByRole('option', { name: option, exact: true }).click();
  // The "Any …" choice turns the filter off: the pill is then named by its label alone
  const name = /^(Any|All) /.test(option) ? label : `${label}: ${option}`;
  await expect(page.getByRole('combobox', { name, exact: true })).toBeVisible();
}

async function expectAccessible(page: Page) {
  // No horizontal scrolling: on phones it makes the browser zoom out and hides fixed footers (#31)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(1);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => `${n.target.join(' ')} [${(n.any[0]?.message || '').slice(0, 120)}]`).join(' | ')}`)
  ).toEqual([]);
}

test('candidate: applications page lists the application', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/applications');
  await expect(page.getByText(jobTitle).first()).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('candidate: browse jobs shows the open job', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/browse-jobs');
  await expect(page.getByText(jobTitle).first()).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('employer: dashboard shows the posting', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  await expect(page.getByText(jobTitle).first()).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('employer: talent search finds the candidate (#41)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/talent-search');
  await page.getByLabel('Skills (comma-separated)').fill('Grants Management');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('heading', { name: candidate.name, exact: true })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('admin: dashboard lists users and jobs', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin');
  await page.getByLabel('Search users').fill(`pw.employer.${run}`);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('cell', { name: employer.email, exact: true })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  await page.getByRole('tab', { name: 'Jobs' }).click();
  await expect(page.getByRole('cell', { name: jobTitle, exact: true })).toBeVisible({ timeout: 20_000 });
});

test('admin: top bar has admin links only', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Log out' })).toBeVisible();
  for (const label of ['My jobs', 'Profile', 'Find jobs']) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0);
  }
});

test('admin: candidate pages redirect to the dashboard', async ({ page }) => {
  await signIn(page, 'admin');
  for (const path of ['/applications', '/recommended-jobs', '/saved-jobs', '/profile']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin$/, { timeout: 20_000 });
  }
});

test('employer: change first and last name in Settings', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/settings');
  const form = page.getByRole('form', { name: 'Your name' });
  await expect(form).toBeVisible({ timeout: 20_000 });
  await form.getByLabel('First name').fill('Dana');
  await form.getByLabel('Last name').fill('Recruiter');
  await form.getByRole('button', { name: 'Save name' }).click();
  await expect(form.getByText('Your name has been saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('form', { name: 'Your name' }).getByLabel('First name')).toHaveValue('Dana', { timeout: 20_000 });
  await expectAccessible(page);
  // Candidates change their name in Profile, not here
  await signIn(page, 'candidate');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('form', { name: 'Your name' })).toHaveCount(0);
});

test('admin: settings has no delete-account form', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Delete account' })).toHaveCount(0);
});

// Page access by account type (#73, #75-#80): [role, pages opened, where they must land]
const accessRules: [string, string[], RegExp][] = [
  ['candidate', ['/employer', '/employer/jobs', '/talent-search', '/login', '/join-now'], /\/browse-jobs$/],
  ['employer', ['/applications', '/saved-jobs', '/recommended-jobs', '/profile', '/personal-information/step-one', '/login'], /\/employer$/],
  ['admin', ['/employer', '/personal-information/step-one', '/join-now'], /\/admin$/],
  ['visitor', ['/settings', '/applications', '/saved-jobs', '/recommended-jobs', '/profile', '/employer', '/employer/candidates', '/talent-search', '/personal-information/step-one'], /\/login$/],
];

for (const [role, paths, landing] of accessRules) {
  test(`${role}: pages for other users redirect home`, async ({ page }) => {
    test.setTimeout(120_000);
    if (role !== 'visitor') await signIn(page, role);
    for (const path of paths) {
      await page.goto(path);
      await expect(page, `opening ${path}`).toHaveURL(landing, { timeout: 20_000 });
    }
  });
}

test('employer: login form still lands on the dashboard (#80)', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(employer.email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/employer$/, { timeout: 20_000 });
});

test('new candidate: email verification continues into onboarding (#78)', async ({ page }) => {
  const email = `pw.signup.${Date.now()}.${test.info().project.name}@example.test`;
  await api('/api/v1/onboarding/register', { method: 'POST', body: { fullName: 'Sam Newcomer', email, password, confirmPassword: password, role: 'Candidate', agreeToTerms: true } });
  await page.goto(`/email-sent?email=${encodeURIComponent(email)}&role=Candidate`);
  const otp = readOtp(email)!;
  const boxes = page.locator('input');
  for (let i = 0; i < otp.length; i++) await boxes.nth(i).fill(otp[i]);
  await page.locator('main button, form button').filter({ hasText: /verify|continue|confirm/i }).first().click();
  await expect(page).toHaveURL(/\/email-verified/, { timeout: 20_000 });
  await page.goto('/personal-information/step-one'); // old address redirects to the wizard
  await expect(page).toHaveURL(/\/personal-information$/, { timeout: 20_000 });
  await expect(page.locator('h1').first()).toBeVisible();
});

test('employer: help assistant starts in Employer mode (#81)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/about');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Ask TriMerge/ }).last().click();
  await expect(page.getByRole('button', { name: 'Post jobs' })).toBeVisible();
});

test('admin invites a TriMerge recruiter who sets a password and lands in the portal', async ({ page }) => {
  const email = `pw.invited.${Date.now()}.${test.info().project.name}@example.test`;
  await signIn(page, 'admin');
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Recruiter invitations' }).click();
  await page.getByLabel('Email *').fill(email);
  await page.getByLabel('First name').fill('Ivy');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await page.getByLabel('Invitation link').inputValue();
  await expect(page.getByRole('cell', { name: email, exact: true })).toBeVisible();
  await expectAccessible(page);
  // The invited recruiter opens the link (signed out)
  await page.evaluate(() => localStorage.clear());
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await expect(page.getByText(`Your account will use ${email}.`)).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('Full name').fill('Ivy Recruiter');
  await page.getByLabel('Password (at least 12 characters)').fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('checkbox').check();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page).toHaveURL(/\/employer$/, { timeout: 20_000 });
});

test('public sign-up is for candidates only', async ({ page }) => {
  await page.goto('/join-now');
  await expect(page.getByText('Recruiter accounts are created by invitation', { exact: false })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Hiring/ })).toHaveCount(0);
});

test('employer portal top bar: Help, Notifications, account and Ask TriMerge', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(page.getByRole('link', { name: /Contact TriMerge support/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await expect(page.getByRole('link', { name: 'See all candidates' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Account menu/ }).click();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Company profile' })).toHaveCount(0); // TriMerge is the only company
  await page.keyboard.press('Escape');
  // The floating launcher is hidden in the portal; the top bar button opens the assistant in Employer mode
  await page.getByRole('button', { name: 'Ask TriMerge' }).click();
  await expect(page.getByRole('button', { name: 'Post jobs' })).toBeVisible();
  await page.waitForTimeout(600); // let the panel's fade-in finish before measuring contrast
  await expectAccessible(page);
});

test('navbar on Browse Jobs keeps employer and visitor navigation (#74)', async ({ page }) => {
  await page.goto('/browse-jobs');
  await expect(page.getByRole('link', { name: 'Sign up' })).toBeVisible();
  await signIn(page, 'employer');
  await page.goto('/browse-jobs');
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
});

// ---------------- Walkthrough fixes (#87-#95) ----------------

const publicJobs = async (search: string) => (await api(`/api/v1/public/jobs?page=1&limit=5&search=${encodeURIComponent(search)}`)).data.jobs as { title: string; location: string }[];

// Job-post wizard (one question per screen): open "Create a job post" and start a brand new post
async function startNewJobPost(page: Page, title: string) {
  await page.goto('/employer/jobs/new');
  const wizard = page.getByRole('region', { name: 'Job post form' });
  await wizard.getByText('Create a brand new post').click();
  await wizard.getByRole('button', { name: 'Continue →' }).click();
  await wizard.getByLabel('Job title *').fill(title);
  return wizard;
}

// Answer each required question that is still empty and continue until the screen whose heading
// starts with `stopAt` (default: the Review screen)
async function advanceWizard(page: Page, stopAt = 'Review') {
  const wizard = page.getByRole('region', { name: 'Job post form' });
  const pick = async (group: string, index = 0) => {
    if (!(await wizard.locator(`input[name="${group}"]:checked`).count())) await wizard.locator(`input[name="${group}"]`).nth(index).check();
  };
  for (let i = 0; i < 14; i++) {
    const heading = (await wizard.locator('h2').first().innerText()).trim();
    if (heading.startsWith(stopAt)) return wizard;
    if (heading.startsWith('Location type')) await pick('location-type');
    if (heading.startsWith('Location *')) {
      const city = wizard.getByLabel('City *');
      if (await city.count() && !(await city.inputValue())) await city.fill('Tallahassee');
      const state = wizard.getByLabel('State *');
      if (await state.count() && !(await state.inputValue())) await state.selectOption('Florida');
      await pick('us-citizen', 1);
    }
    if (heading.startsWith('Hiring timeframe')) await pick('timeframe');
    if (heading.startsWith('Job type')) await pick('job-type', 2);
    if (heading.startsWith('Pay')) {
      // The first field is "Minimum", "Starting amount" or "Amount" depending on how pay is shown
      const min = wizard.locator('#jp-paymin');
      if (await min.count() && !(await min.inputValue())) await min.fill('30');
      const max = wizard.locator('#jp-paymax');
      if (await max.count() && !(await max.inputValue())) await max.fill('40');
    }
    if (heading.startsWith('Job description') && !(await wizard.locator('[contenteditable="true"]').first().innerText()).trim()) {
      await wizard.getByRole('button', { name: 'Improve your job description' }).click();
    }
    await wizard.getByRole('button', { name: 'Continue →' }).click();
    await expect(wizard.locator('h2').first()).not.toHaveText(heading);
  }
  throw new Error(`Wizard never reached "${stopAt}"`);
}

test('visitor: sign-up form explains the 12-character password rule (#91)', async ({ page }) => {
  await page.goto('/join-now');
  await page.getByLabel('Full name').fill('Short Password');
  await page.getByLabel('Email', { exact: true }).fill('short.password@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Abcd1234!xy');
  await page.getByLabel('Confirm password', { exact: true }).fill('Abcd1234!xy');
  await page.locator('#terms').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'at least 12 characters' })).toBeVisible();
});

test('new candidate: unfinished onboarding returns to onboarding and blocks applying (#93)', async ({ page }) => {
  const email = `pw.unfinished.${Date.now()}.${test.info().project.name}@example.test`;
  const session = await signUp(email, 'Una Finished', 'Candidate');
  const job = (await api(`/api/v1/public/jobs?page=1&limit=1&search=${encodeURIComponent(jobTitle)}`)).data.jobs[0];
  const refused = await api('/api/v1/applications', { method: 'POST', token: session.accessToken, body: { jobId: job._id } });
  expect(refused.status).toBe(403);
  expect(refused.data.message).toContain('Complete your profile');
  await page.goto('/login');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/personal-information$/, { timeout: 20_000 });
});

test('employer: editing a job keeps the city (#89)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  // Desktop and mobile runs can share the account, so the same job may be listed twice
  const row = page.getByRole('row').filter({ hasText: cityJob }).first();
  await row.getByTitle('Edit job').click();
  const wizard = await advanceWizard(page);
  await wizard.getByRole('button', { name: /Save changes/ }).click();
  await expect(page).toHaveURL(/\/employer\/jobs$/, { timeout: 20_000 });
  await expect.poll(async () => (await publicJobs(cityJob))[0]?.location).toBe('Tallahassee, Florida, United States');
});

test('employer: close and reopen a job (#90)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  const status = page.getByLabel(`Status for ${closeJob}`);
  await status.selectOption('CLOSED');
  await expect(page.getByText(`"${closeJob}" is now closed.`)).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await publicJobs(closeJob)).length).toBe(0);
  // A closed job is also hidden from signed-in candidates
  await signIn(page, 'candidate');
  await page.goto('/browse-jobs');
  await page.getByPlaceholder('Job title or keywords').fill(closeJob);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('No jobs found.')).toBeVisible({ timeout: 20_000 });
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  await page.getByLabel(`Status for ${closeJob}`).selectOption('OPEN');
  await expect(page.getByText(`"${closeJob}" is now open.`)).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await publicJobs(closeJob)).length).toBe(1);
});

test('employer: jobs table filters, counts and private tags (portal phase 2)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  const row = page.getByRole('row').filter({ hasText: jobTitle });
  await expect(row.getByRole('link', { name: /^1\s*All$/ })).toBeVisible({ timeout: 20_000 }); // the candidate applied
  await row.getByRole('button', { name: `More actions for ${jobTitle}` }).click();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const tag = `Grants ${test.info().project.name}`;
  await page.getByPlaceholder('Add a tag, e.g. Federal').fill(tag);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Save tags' }).click();
  await expect(page.getByText(`Tags saved for "${jobTitle}".`)).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('Filter by tag').selectOption(tag);
  await expect(page.getByRole('status').filter({ hasText: /^1 result$/ })).toBeVisible();
  await expectAccessible(page);
  // Tags page lists it and links back to the filtered table
  await page.getByRole('link', { name: 'Tags', exact: true }).click();
  // On phones each cell is also named by its column label ("Tag name")
  await expect(page.getByRole('cell', { name: new RegExp(`^(Tag name )?${tag}$`) })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  // Candidates never see tags
  const job = (await publicJobs(jobTitle))[0] as Record<string, unknown>;
  expect(JSON.stringify(job)).not.toContain(tag);
});

test('candidate: an applied job shows Applied instead of Apply Now (#94)', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/browse-jobs');
  await page.getByPlaceholder('Job title or keywords').fill(jobTitle);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.locator('.bjx-list').getByRole('button', { name: jobTitle }).click();
  // Job details: the right column on wide screens, full screen on phones
  const details = page.locator('[aria-label="Job details"]:visible');
  await expect(details.getByText('Applied', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(details.getByRole('button', { name: 'Apply Now' })).toHaveCount(0);
  // The card shows it too
  await page.keyboard.press('Escape');
  await expect(page.locator('.bjx-row').filter({ hasText: jobTitle }).getByText('Applied', { exact: true })).toBeVisible();
});

test('visitor: home page search, popular searches and sector links', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Find your next career opportunity' })).toBeVisible();
  // The hero photo is shown whole: its box keeps the image's own 1200x627 ratio
  const ratio = await page.locator('.hm-hero-img').evaluate((img) => img.clientWidth / img.clientHeight);
  expect(Math.abs(ratio - 1200 / 627)).toBeLessThan(0.03);
  await expectAccessible(page);
  await page.getByRole('navigation', { name: 'Popular searches' }).getByRole('link', { name: 'Accountant', exact: true }).click();
  await expect(page).toHaveURL(/\/browse-jobs\?q=Accountant$/);
  await expect(page.getByPlaceholder('Job title or keywords')).toHaveValue('Accountant');
  await page.goto('/');
  await page.getByRole('link', { name: /^Healthcare/ }).click();
  await expect(page).toHaveURL(/\/browse-jobs\?sector=HEALTHCARE$/);
  await expect(page.getByRole('combobox', { name: /^Sector/ })).toContainText('Healthcare');
});

test('visitor: filter jobs by sector and employment type (#95)', async ({ page }) => {
  await page.goto('/browse-jobs');
  await page.getByPlaceholder('Job title or keywords').fill(String(run));
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText(cityJob).first()).toBeVisible({ timeout: 20_000 });
  await pickFilter(page, 'Sector', 'Emergency Management & Resiliency');
  await expect(page.getByText(jobTitle)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByText(cityJob).first()).toBeVisible();
  await pickFilter(page, 'Job type', 'Full-time');
  await expect(page.getByText('No jobs found.')).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('visitor: Where suggests cities, and pay, distance, experience and date filters narrow the list', async ({ page }) => {
  await page.goto('/browse-jobs');
  await page.getByPlaceholder('Job title or keywords').fill(String(run));
  const where = page.getByRole('combobox', { name: 'Where' });
  await where.pressSequentially('Tallah');
  await expect(page.getByRole('option', { name: 'Tallahassee, FL' })).toBeVisible({ timeout: 20_000 });
  await where.press('ArrowDown'); // "Your location" is always the first option
  await where.press('ArrowDown');
  await where.press('Enter'); // picks the suggestion
  await expect(where).toHaveValue('Tallahassee, FL');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText(cityJob).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(jobTitle)).toHaveCount(0); // the Orlando job is ~230 miles away
  await pickFilter(page, 'Distance', 'Within 5 miles');
  await pickFilter(page, 'Date posted', 'Last 24 hours');
  await expect(page.getByText(cityJob).first()).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  await pickFilter(page, 'Experience level', 'Senior level');
  await expect(page.getByText('No jobs found.')).toBeVisible({ timeout: 20_000 });
  await pickFilter(page, 'Experience level', 'Any experience');
  await pickFilter(page, 'Pay', '$150,000+ a year');
  await expect(page.getByText('No jobs found.')).toBeVisible({ timeout: 20_000 });
});

test('visitor: "Your location", Distance without a city, live search and sort', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 30.4383, longitude: -84.2807 }); // Tallahassee
  await page.goto('/browse-jobs');
  await expect(page.getByRole('heading', { level: 2, name: 'All jobs' })).toBeVisible({ timeout: 20_000 });
  // Live search: no button press needed
  await page.getByPlaceholder('Job title or keywords').fill(String(run));
  await expect(page.getByRole('heading', { level: 2, name: `${run} jobs` })).toBeVisible({ timeout: 20_000 });
  // Distance with an empty Where uses the browser location
  await pickFilter(page, 'Distance', 'Within 5 miles');
  await expect(page.getByRole('combobox', { name: 'Where' })).toHaveValue('Tallahassee, FL', { timeout: 20_000 });
  await expect(page.getByRole('heading', { level: 2, name: `${run} jobs in Tallahassee, FL` })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(cityJob).first()).toBeVisible();
  // "Your location" is the first suggestion
  const where = page.getByRole('combobox', { name: 'Where' });
  await where.fill('');
  await where.click();
  await expect(page.getByRole('option').first()).toHaveText('Your location');
  await page.getByRole('option', { name: 'Your location' }).click();
  await expect(where).toHaveValue('Tallahassee, FL', { timeout: 20_000 });
  // Sort
  await page.getByLabel('Sort by').selectOption('date');
  await expect(page.getByLabel('Sort by')).toHaveValue('date');
  await expectAccessible(page);
});

test('visitor: arrow keys move through the job list and show each job', async ({ page }) => {
  test.skip(test.info().project.name === 'mobile', 'the details sit beside the list on wide screens only');
  await page.goto('/browse-jobs');
  const titles = page.locator('.bjx-list .bjx-title button');
  await expect(titles.nth(1)).toBeVisible({ timeout: 20_000 });
  const second = (await titles.nth(1).textContent())!.trim();
  await titles.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(titles.nth(1)).toBeFocused();
  await expect(page.locator('.bjx-pane').getByRole('heading', { level: 2, name: second })).toBeVisible();
  await expect(titles.nth(1)).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(titles.first()).toBeFocused();
});

test('visitor: load more reaches every job (#92)', async ({ page }) => {
  const total = (await api('/api/v1/public/jobs?page=1&limit=1')).data.pagination.total as number;
  test.skip(total <= 50, 'needs more than 50 open jobs');
  await page.goto('/browse-jobs');
  // Other tests may post jobs meanwhile, so only check that a count is shown
  await expect(page.getByText(/^\d+ jobs?$/)).toBeVisible({ timeout: 20_000 });
  // Pages hold 50 jobs: keep loading until the button disappears (local databases grow with test runs)
  const more = page.getByRole('button', { name: 'Load more jobs' });
  for (let i = 0; i < Math.ceil(total / 50) + 5 && await more.count(); i++) {
    await more.click();
    await expect(page.getByRole('button', { name: 'Loading…' })).toHaveCount(0, { timeout: 20_000 });
  }
  await expect(more).toHaveCount(0, { timeout: 20_000 });
});

test('candidate: onboarding pages are accessible', async ({ page }) => {
  await signIn(page, 'candidate');
  for (const path of ['/personal-information/step-one', '/personal-information/step-two']) {
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    await expectAccessible(page);
  }
});

test('employer: job description assistant drafts and flags wording (#40)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  await startNewJobPost(page, 'Cybersecurity Analyst');
  await advanceWizard(page, 'Job description');
  await page.getByRole('button', { name: 'Improve your job description' }).click();
  await expect(page.getByText('Assess systems against NIST and agency security controls')).toBeVisible();
  // Typing biased wording shows the inclusive-language warning
  const summary = page.locator('[contenteditable="true"]').first();
  await summary.click();
  await summary.press('End');
  await summary.pressSequentially(' Looking for a young rockstar.');
  await expect(page.getByText('Inclusive language check')).toBeVisible();
});

test('employer: job location uses local data and a free-text city (#43)', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => { if (r.url().includes('countriesnow')) external.push(r.url()); });
  await signIn(page, 'employer');
  await page.goto('/employer/jobs');
  await startNewJobPost(page, 'Grants Coordinator');
  const wizard = await advanceWizard(page, 'Location type');
  await wizard.getByText('In person', { exact: true }).click();
  await wizard.getByRole('button', { name: 'Continue →' }).click();
  await wizard.getByLabel('State *').selectOption('Florida');
  await wizard.getByLabel('City *').fill('Tallahassee');
  await expect(wizard.getByLabel('City *')).toHaveValue('Tallahassee');
  expect(external).toEqual([]);
});

// ---------------- Phase 2 (M7 / M8) ----------------

test('candidate: top bar reaches every candidate page, Log out signs out (#49)', async ({ page }) => {
  test.setTimeout(120_000); // three pages, each with an axe scan
  await signIn(page, 'candidate');
  await page.goto('/applications');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(page.getByRole('button', { name: /My account/ })).toHaveCount(0);
  for (const [label, path] of [['Profile', '/profile'], ['Find jobs', '/browse-jobs'], ['My jobs', '/applications']] as const) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator('h1').first()).toBeAttached();
    await expectAccessible(page);
  }
  // Password and account: from the profile settings window
  await page.goto('/profile');
  await page.getByRole('button', { name: /Recruiters can/ }).click();
  await page.getByRole('dialog').getByRole('link', { name: /Password and account/ }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
  await nav.getByRole('button', { name: 'Log out' }).click();
  await expect(nav.getByRole('link', { name: 'Log in' })).toBeVisible();
});

test('candidate: edit profile and hide from talent search (#50, #60)', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/profile');
  await page.getByRole('tab', { name: 'Preferences' }).click();
  await expect(page).toHaveURL(/\/profile\?tab=preferences$/);
  await page.getByRole('button', { name: /^(Edit|Add) job titles$/ }).click();
  await page.getByLabel('Add a job title').fill('Senior Grants Analyst');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Senior Grants Analyst' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  // Qualifications are on the Resume tab
  await page.getByRole('tab', { name: 'Resume' }).click();
  await page.getByRole('button', { name: 'Edit Skills' }).click();
  await page.getByLabel('Skills', { exact: true }).fill('Grants Management, Excel, GASB');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Grants Management, Excel, GASB')).toBeVisible();
  // Hide from talent search in the profile settings window
  await page.getByRole('button', { name: 'Recruiters can find you' }).click();
  await page.getByRole('dialog').getByLabel(/Recruiters can't find you/).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: "Recruiters can't find you" })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.goto('/profile?tab=preferences');
  await expect(page.getByText(/Senior Grants Analyst/).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: "Recruiters can't find you" })).toBeVisible();
  await expectAccessible(page);
  // restore visibility for the talent-search test
  await page.getByRole('button', { name: "Recruiters can't find you" }).click();
  await page.getByRole('dialog').getByLabel(/Recruiters can find you/).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Recruiters can find you' })).toBeVisible({ timeout: 20_000 });
});

test('candidate: save a job and find it in My jobs > Saved (#51)', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/browse-jobs');
  await page.locator('.bjx-list').getByRole('button', { name: jobTitle }).click();
  // Wait for that job's details (and its saved state) before saving
  await expect(page.getByRole('heading', { level: 2, name: jobTitle })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /^(Save job|Saved)$/ })).toBeEnabled();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Save job' }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/saved-jobs'); // old address redirects to the Saved tab
  await expect(page).toHaveURL(/\/applications\?tab=saved$/, { timeout: 20_000 });
  await expect(page.getByRole('tab', { name: 'Saved' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: jobTitle })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
});

test('candidate: recommended jobs is turned off and redirects to Browse jobs', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/recommended-jobs');
  await expect(page).toHaveURL(/\/browse-jobs$/, { timeout: 20_000 });
});

test('candidate: My jobs tabs are plain lists without counts', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/applications');
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveText(['Saved', 'Invitations', 'Applied', 'Interviews', 'Archived']);
  await expect(page.getByRole('tab', { name: 'Applied' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Invitations' }).click();
  await expect(page.getByText('No invitations.')).toBeVisible();
  await expectAccessible(page);
});

test('candidate: change password from Settings (#57)', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible({ timeout: 20_000 });
  const fill = async (from: string, to: string) => {
    await page.getByLabel('Current password').fill(from);
    await page.getByLabel(/^New password/).fill(to);
    await page.getByLabel('Confirm new password').fill(to);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Your password has been changed.')).toBeVisible();
    await expect(page.getByLabel('Current password')).toHaveValue(''); // cleared only on success
  };
  await fill(password, 'Temp-Passw0rd-123!');
  await fill('Temp-Passw0rd-123!', password);
  // The page signed this device back in: the stored refresh token must still work
  const refreshed = await page.evaluate(async (api) => {
    const r = await fetch(`${api}/api/v1/auth/refresh-token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: localStorage.getItem('tm_refresh') }) });
    return r.status;
  }, API);
  expect(refreshed).toBe(200);
  await expectAccessible(page);
});

test('candidate: profile header, work history and availability', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/profile');
  // About you window: name, title, phone (hidden from recruiters), location, website
  await page.getByRole('button', { name: 'Edit about you' }).click();
  const about = page.getByRole('dialog', { name: 'About you' });
  await about.getByLabel('First name').fill('Robin');
  await about.getByLabel('Title').fill('Grants Specialist');
  // The number is formatted while typed, and refused when it is not a real number
  await about.getByLabel('Phone').fill('123');
  await about.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(about.getByRole('alert')).toHaveText('Enter a valid phone number for the selected country code.');
  await about.getByLabel('Phone').fill('3055550100');
  await expect(about.getByLabel('Phone')).toHaveValue('(305) 555-0100');
  await about.getByRole('button', { name: 'Show my number to recruiters' }).click();
  await expect(about.getByRole('button', { name: 'Show my number to recruiters' })).toHaveAttribute('aria-pressed', 'false');
  await about.getByRole('textbox', { name: /^Location/ }).fill('Tampa, FL');
  await about.getByLabel('Website').fill('https://robin.example.com');
  await expectAccessible(page);
  await about.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(about).toBeHidden();
  await expect(page.getByText('Grants Specialist')).toBeVisible();
  await expect(page.getByText('Tampa, FL, US')).toBeVisible();
  await expect(page.getByText(/\+1 \(305\) 555-0100/)).toBeVisible();
  // Profile photo from the camera button, removed in About you: the initials come back
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.getByLabel('Profile photo file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('img', { name: 'Profile photo' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit about you' }).click();
  await about.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('img', { name: 'Profile photo' })).toHaveCount(0);
  await about.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Add profile photo' })).toBeVisible();
  // Two jobs in the work history (Resume tab), then remove one
  for (const [title, employer] of [['Analyst', 'Acme'], ['Senior Analyst', 'Globex']]) {
    await page.getByRole('button', { name: 'Add experience' }).click();
    await page.getByLabel('Job title', { exact: true }).fill(title);
    await page.getByLabel('Company').fill(employer);
    await page.getByLabel('Start', { exact: true }).fill('2020-01');
    await page.getByLabel('I currently work here').check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expectAccessible(page);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Remove Analyst', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Analyst', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Senior Analyst', exact: true })).toBeVisible();
  // Availability switch is saved at once
  await page.getByRole('tab', { name: 'Preferences' }).click();
  await page.getByRole('switch', { name: /available to start immediately/ }).check();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await page.getByRole('tab', { name: 'Preferences' }).click();
  await expect(page.getByRole('switch', { name: /available to start immediately/ })).toBeChecked({ timeout: 20_000 });
  await expectAccessible(page);
});

test('session: an expired access token is refreshed automatically (#55)', async ({ page }) => {
  // Fresh login: other tests change the password, which revokes older refresh tokens
  sessions.candidate = (await api('/api/v1/auth/login', { method: 'POST', body: { email: candidate.email, password } })).data;
  await signIn(page, 'candidate');
  // Simulate an expired/invalid access token; the refresh token is still valid
  await page.evaluate(() => localStorage.setItem('tm_token', 'expired.invalid.token'));
  await page.goto('/profile');
  await expect(page.getByRole('tab', { name: 'Preferences' })).toBeVisible({ timeout: 20_000 });
  const token = await page.evaluate(() => localStorage.getItem('tm_token'));
  expect(token).not.toBe('expired.invalid.token');
});

test('employer: review an applicant and shortlist them (#47, #48)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer');
  await page.getByRole('link', { name: 'Candidates' }).first().click();
  await page.getByLabel('Job', { exact: true }).selectOption({ label: `${jobTitle} (Orlando, FL)` });
  // The candidate opens on their own page (Indeed-style)
  await page.getByRole('link', { name: candidate.name, exact: true }).click();
  await expect(page).toHaveURL(/\/employer\/candidates\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { level: 1, name: candidate.name })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('1 of 1')).toBeVisible();
  await page.getByRole('tab', { name: 'Application' }).click();
  await expect(page.getByText('Interested in this role.')).toBeVisible();
  await page.getByLabel('Application status').selectOption('SHORTLISTED');
  await expect(page.getByText(/is now "Shortlisted"/)).toBeVisible();
  await expectAccessible(page);
});

test('employer: hiring stages, private marks and find candidates (portal phase 3)', async ({ page }) => {
  await signIn(page, 'employer');
  await page.goto('/employer/candidates');
  // Stage tabs show counts; the candidate is found by search
  await expect(page.getByRole('group', { name: 'Hiring stage' }).getByRole('button', { name: /^All \d+$/ })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('Search candidates').fill(candidate.name);
  await expect(page.getByRole('link', { name: candidate.name, exact: true })).toBeVisible({ timeout: 20_000 });
  // Private mark: ✓ toggles on, and the "Shortlist (✓)" filter keeps the candidate
  const yes = page.getByRole('button', { name: `Shortlist: ${candidate.name}` }).first();
  if ((await yes.getAttribute('aria-pressed')) !== 'true') await yes.click();
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Filter by your mark').selectOption('YES');
  await expect(page.getByRole('link', { name: candidate.name, exact: true })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  // Find candidates for another job that needs Excel: the candidate applied elsewhere and fits
  await page.goto('/employer/candidates?tab=find');
  await page.getByLabel('Job', { exact: true }).selectOption({ label: `${closeJob} (Miami, Florida, United States)` });
  await expect(page.getByRole('heading', { name: `Matched candidates for ${closeJob}` })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('link', { name: candidate.name, exact: true })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  // The candidate never sees the employer's mark
  const mine = await api('/api/v1/applications/my-applications', { token: sessions.candidate.accessToken });
  expect(JSON.stringify(mine.data)).not.toContain('"interest"');
});

test('employer: departments match TriMerge sectors (#62)', async ({ page }) => {
  await signIn(page, 'employer');
  const wizard = await startNewJobPost(page, 'Emergency Planner');
  const department = wizard.getByLabel('Department');
  await expect(department).toBeVisible();
  await department.selectOption('EMERGENCY_MANAGEMENT');
  await expect(department.locator('option', { hasText: 'Marketing' })).toHaveCount(0);
});

test('candidate: resume picker in the application form is keyboard accessible (#24, #63)', async ({ page }) => {
  await signIn(page, 'candidate');
  await page.goto('/browse-jobs');
  await page.getByPlaceholder('Job title or keywords').fill(cityJob);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.locator('.bjx-list').getByRole('button', { name: cityJob }).click();
  await page.getByRole('button', { name: 'Apply Now' }).click();
  await expect(page.getByRole('button', { name: /Resume: choose a file/ })).toBeVisible({ timeout: 15_000 });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Resume: choose a file/ }).focus();
  await page.keyboard.press('Enter');
  await chooser;
});
