import type { Metadata } from 'next';
import TalentSearchPage from '../../talent-search/page';

export const metadata: Metadata = { title: 'Talent search' };

// Same search as /talent-search (#41), inside the employer portal
export default function Page() {
  return <TalentSearchPage />;
}
