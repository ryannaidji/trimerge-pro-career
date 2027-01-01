// Candidate sign-up and the Indeed-style onboarding wizard, end to end in a real browser:
// join now -> email code -> resume upload (pre-fill) -> location -> preferences -> experience -> review.
// The verification code is read from the API logs (console email driver), so this needs the local Docker stack.
// See docs/candidate-onboarding.md.
// Author: Ryan Naidji
import { execSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const password = 'Str0ng-Passw0rd!';

function readOtp(email: string) {
  const logs = execSync('docker compose logs api --no-color --tail 600', { encoding: 'utf8', cwd: '..' });
  return logs.split('[email:console]').filter((b) => b.includes(`To: ${email}`)).at(-1)?.match(/code is: (\d+)/)?.[1];
}

const RESUME_HTML = `<html><body style="font-family: Arial">
<h1>Jordan Rivera</h1>
<p>Senior Cloud Engineer</p>
<p>Austin, TX 78701 | (512) 555-0142 | jordan@example.test | linkedin.com/in/jordanrivera</p>
<h2>PROFESSIONAL SUMMARY</h2>
<p>Cloud engineer with 9 years of experience building secure AWS and Azure platforms for state agencies.</p>
<p></p>
<h2>SKILLS</h2>
<p>AWS, Azure, Terraform, Kubernetes, Python, NIST, Agile</p>
</body></html>`;

test('a new candidate signs up and completes the onboarding', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const email = `pw.onboarding.${Date.now()}.${testInfo.project.name}@example.test`;

  // A real PDF resume, printed by the browser
  const printer = await browser.newPage();
  await printer.setContent(RESUME_HTML);
  const resumePdf = await printer.pdf({ format: 'Letter' });
  await printer.close();

  // 1. Sign up
  await page.goto('/join-now');
  await page.getByLabel('Full name').fill('Jordan Rivera');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.locator('#terms').check();
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/email-sent/);

  // 2. Email verification code
  await expect.poll(() => readOtp(email), { timeout: 15_000 }).toBeTruthy();
  const otp = readOtp(email)!;
  for (let i = 0; i < otp.length; i++) await page.getByLabel(`Verification code digit ${i + 1}`).fill(otp[i]!);
  await page.getByRole('button', { name: /verify/i }).first().click();
  await expect(page).toHaveURL(/email-verified/);
  await page.getByRole('link', { name: /continue to onboarding/i }).click();

  // 3. Resume (pre-fills the next steps)
  await expect(page.getByRole('heading', { name: 'Add your resume' })).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await page.locator('#resume-file').setInputFiles({ name: 'jordan-rivera.pdf', mimeType: 'application/pdf', buffer: resumePdf });
  await expect(page.getByText(/We pre-filled your/)).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: testInfo.outputPath('1-resume.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // 4. Contact and location: pre-filled from the resume
  await expect(page.getByRole('heading', { name: 'Where are you located?' })).toBeVisible();
  await expect(page.getByLabel('City')).toHaveValue('Austin');
  await expect(page.getByLabel(/^State/)).toHaveValue('TX');
  await page.getByText('Willing to relocate').click();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('2-location.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // 5. Job preferences
  await expect(page.getByRole('heading', { name: 'What are you looking for?' })).toBeVisible();
  await expect(page.getByLabel('Desired job title')).toHaveValue('Senior Cloud Engineer');
  await page.getByRole('button', { name: 'Full-time' }).click();
  await page.getByRole('button', { name: 'Remote' }).click();
  await page.getByLabel('Minimum pay amount').fill('120000');
  await page.getByRole('radio', { name: 'Within 2 weeks' }).click();
  await page.getByRole('radiogroup', { name: /authorized to work/i }).getByRole('radio', { name: 'Yes' }).click();
  await page.getByRole('radiogroup', { name: /sponsorship/ }).getByRole('radio', { name: 'No' }).click();
  await page.getByLabel('Security clearance').selectOption('SECRET');
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('3-preferences.png'), fullPage: true });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  // 6. Experience and skills: skills come from the resume
  await expect(page.getByRole('heading', { name: 'Your experience' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Your skills' })).toContainText('Terraform');
  await page.getByLabel('Most recent employer').fill('Acme Gov Solutions');
  await page.getByLabel('Highest level of education').selectOption('BACHELOR');
  await page.getByLabel('Skills', { exact: true }).fill('FedRAMP');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Your skills' })).toContainText('FedRAMP');
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('4-experience.png'), fullPage: true });

  // Leaving and coming back resumes at the saved step
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review your profile' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Review your profile' })).toBeVisible();

  // 7. Review and finish
  await expect(page.getByText('Austin, TX, United States 78701')).toBeVisible();
  await expect(page.getByText('$120,000 per year')).toBeVisible();
  await expect(page.getByText('Acme Gov Solutions')).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('5-review.png'), fullPage: true });
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page).toHaveURL(/\/browse-jobs$/);

  // The saved profile shows on "My profile"
  // (header, then the Resume tab: preview, work history, qualifications)
  await page.goto('/profile');
  await expect(page.getByText('Austin, TX, US', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.pv-thumb canvas')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Open the preview/ }).click();
  await expect(page.getByRole('region', { name: 'Resume preview' }).locator('canvas').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Secret', { exact: true })).toBeVisible();
  await expect(page.getByText('Acme Gov Solutions')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('6-profile.png'), fullPage: true });

  // The onboarding is not shown again once finished
  await page.goto('/personal-information');
  await expect(page).toHaveURL(/\/profile/);
});
