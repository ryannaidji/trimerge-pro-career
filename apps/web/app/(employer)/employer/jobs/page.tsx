import type { Metadata } from 'next';
import { Suspense } from 'react';
import JobsClient from './JobsClient';

export const metadata: Metadata = { title: 'Jobs' };

export default function Page() {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading…</p>}>
      <JobsClient />
    </Suspense>
  );
}
