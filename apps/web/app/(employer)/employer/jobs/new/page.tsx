import type { Metadata } from 'next';
import JobPostPage from '../JobPostPage';

export const metadata: Metadata = { title: 'Create a job post' };

// "Create new": the job-post wizard inside the employer portal
export default function Page() {
  return <JobPostPage />;
}
