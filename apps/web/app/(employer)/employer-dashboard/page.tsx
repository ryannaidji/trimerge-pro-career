import { redirect } from 'next/navigation';

// The employer dashboard moved to the employer portal (docs/employer-portal-redesign.md).
// Old links such as /employer-dashboard?tab=applications&jobId=… keep working.
export default async function EmployerDashboardRedirect({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const tab = first(params.tab);
  const jobId = first(params.jobId);

  if (tab === 'applications') redirect(jobId ? `/employer/candidates?jobId=${encodeURIComponent(jobId)}` : '/employer/candidates');
  // The company profile page was removed: TriMerge is the only company on the platform
  if (tab === 'company') redirect('/employer');
  if (first(params.new) === '1') redirect('/employer/jobs/new');
  if (tab === 'jobs') redirect('/employer/jobs');
  redirect('/employer');
}
