import type { Metadata } from 'next';
import JobPostPage from '../../JobPostPage';

export const metadata: Metadata = { title: 'Edit job post' };

// Edit a job or finish a draft, inside the employer portal
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobPostPage jobId={id} />;
}
