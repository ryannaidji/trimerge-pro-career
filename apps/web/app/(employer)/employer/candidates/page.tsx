import type { Metadata } from 'next';
import { Suspense } from 'react';
import CandidatesClient from './CandidatesClient';

export const metadata: Metadata = { title: 'Candidates' };

export default function Page() {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading…</p>}>
      <CandidatesClient />
    </Suspense>
  );
}
