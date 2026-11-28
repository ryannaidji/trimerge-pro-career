import type { Metadata } from 'next';
import { Suspense } from 'react';
import EmployerDashboardClient from '../../employer-dashboard/EmployerDashboardClient';

export const metadata: Metadata = { title: 'Company profile' };

export default function Page() {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading…</p>}>
      <EmployerDashboardClient view="company" />
    </Suspense>
  );
}
