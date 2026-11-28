import type { Metadata } from 'next';
import { Suspense } from 'react';
import EmployerDashboardClient from '../../../employer-dashboard/EmployerDashboardClient';

export const metadata: Metadata = { title: 'Create a job post' };

// "Create new": the jobs page with the job-post wizard open (template or brand new post)
export default function Page() {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading…</p>}>
      <EmployerDashboardClient view="jobs" openWizard />
    </Suspense>
  );
}
