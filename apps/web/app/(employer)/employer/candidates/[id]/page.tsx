import type { Metadata } from 'next';
import CandidateDetail from './CandidateDetail';

export const metadata: Metadata = { title: 'Candidate' };

// Candidate page (Indeed-style), opened from the Candidates list
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CandidateDetail key={id} id={id} />;
}
