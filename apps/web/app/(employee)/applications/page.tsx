"use client"

// My jobs: one page with five tabs (Saved, Invitations, Applied, Interviews, Archived), each a
// plain list. Replaces the old applications dashboard and the Saved jobs page.
// See docs/simplified-candidate-pages.md. Author: Ryan Naidji
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authFetch } from '@/app/util/session';
import { departmentLabel } from '@/app/util/departments';
import SaveJobButton from '@/app/components/ui/SaveJobButton';

type ApiStatus = 'PENDING' | 'REVIEWED' | 'SHORTLISTED' | 'INTERVIEWING' | 'REJECTED' | 'HIRED';
type JobInfo = { id?: string; _id?: string; title?: string; department?: string; location?: string; status?: string } | null;
type Application = { id: string; status: ApiStatus; createdAt: string; job?: JobInfo };
type Bookmark = { jobId?: JobInfo };

const TABS = [
  { key: 'saved', label: 'Saved' },
  { key: 'invitations', label: 'Invitations' },
  { key: 'applied', label: 'Applied' },
  { key: 'interviews', label: 'Interviews' },
  { key: 'archived', label: 'Archived' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

// Badge colors: blue = in progress, amber = next step, green = good news, gray = closed
const STATUS_TONE: Record<ApiStatus, string> = {
  PENDING: 'info', REVIEWED: 'info', SHORTLISTED: 'good', INTERVIEWING: 'next', REJECTED: 'off', HIRED: 'good',
};

const STATUS_TEXT: Record<ApiStatus, string> = {
  PENDING: 'Applied',
  REVIEWED: 'Viewed by recruiter',
  SHORTLISTED: 'Shortlisted',
  INTERVIEWING: 'Interview',
  REJECTED: 'Not selected',
  HIRED: 'Offer',
};

const EMPTY: Record<TabKey, string> = {
  saved: 'No saved jobs.',
  invitations: 'No invitations.',
  applied: 'No applications.',
  interviews: 'No interviews.',
  archived: 'Nothing archived.',
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const jobLink = (job: JobInfo) => `/browse-jobs?details=${encodeURIComponent(String(job?.id ?? job?._id ?? ''))}`;

const closedJob = (a: Application) => !!a.job?.status && a.job.status !== 'OPEN' && a.status !== 'REJECTED' && a.status !== 'HIRED';

function tabOf(app: Application): TabKey {
  if (app.status === 'REJECTED' || app.status === 'HIRED') return 'archived';
  if (app.job && app.job.status && app.job.status !== 'OPEN') return 'archived';
  if (app.status === 'INTERVIEWING') return 'interviews';
  return 'applied';
}

function Row({ title, meta, side, href }: { title: string; meta: string; side: React.ReactNode; href?: string }) {
  return (
    <li className="mj-row">
      <div style={{ minWidth: 0 }}>
        <h2 className="mj-title">{href ? <Link href={href}>{title}</Link> : title}</h2>
        {meta && <p className="mj-meta">{meta}</p>}
      </div>
      <div className="mj-side">{side}</div>
    </li>
  );
}

export default function MyJobs() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('applied');
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [saved, setSaved] = useState<JobInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some((x) => x.key === t)) setTab(t as TabKey);
  }, []);

  useEffect(() => {
    authFetch('/api/v1/applications/my-applications?limit=50')
      .then(async (res) => {
        if (res.status === 401) return router.replace('/session-expired');
        if (res.status === 403) return router.replace('/unauthorized');
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Could not load your jobs');
        setApplications(data.applications ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your jobs'));
    authFetch('/api/v1/bookmarks/my-bookmarks?limit=50')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        setSaved(res.ok ? ((data.bookmarks ?? []) as Bookmark[]).map((b) => b.jobId ?? null).filter(Boolean) : []);
      })
      .catch(() => setSaved([]));
  }, [router]);

  function select(key: TabKey) {
    setTab(key);
    window.history.replaceState(null, '', `/applications?tab=${key}`);
  }

  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  function onTabKey(e: React.KeyboardEvent, index: number) {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + TABS.length) % TABS.length;
    select(TABS[next].key);
    tabRefs.current[next]?.focus();
  }

  const loading = tab === 'saved' ? saved === null : tab !== 'invitations' && applications === null && !error;
  const apps = (applications ?? []).filter((a) => tabOf(a) === tab);

  let rows: React.ReactNode[] = [];
  if (tab === 'saved') {
    rows = (saved ?? []).map((job) => (
      <Row
        key={String(job?.id ?? job?._id)}
        title={job?.title || 'Job'}
        href={job?.status === 'OPEN' || !job?.status ? jobLink(job) : undefined}
        meta={[departmentLabel(job?.department), job?.location].filter(Boolean).join(' · ')}
        side={<SaveJobButton jobId={String(job?.id ?? job?._id)} />}
      />
    ));
  } else if (tab !== 'invitations') {
    rows = apps.map((a) => (
      <Row
        key={a.id}
        title={a.job?.title || 'Job no longer available'}
        meta={[a.job?.location, `Applied ${shortDate(a.createdAt)}`].filter(Boolean).join(' · ')}
        side={closedJob(a)
          ? <span className="mj-status" data-tone="off">Job closed</span>
          : <span className="mj-status" data-tone={STATUS_TONE[a.status]}>{STATUS_TEXT[a.status]}</span>}
      />
    ));
  }

  return (
    <div className="tp-backdrop" style={{ flex: 1, minHeight: '90vh' }}>
      <div className="tp-container" style={{ paddingTop: '2.5rem', paddingBottom: '3rem', maxWidth: '52rem' }}>
        <div className="mj-head"><h1>My jobs</h1></div>

        <div role="tablist" aria-label="My jobs" className="tp-tabs">
          {TABS.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => { tabRefs.current[i] = el; }}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="mj-panel"
              tabIndex={tab === t.key ? 0 : -1}
              className="tp-tab"
              onClick={() => select(t.key)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="mj-panel" aria-labelledby={`tab-${tab}`} className="mj-panel">
          {error && tab !== 'saved' && tab !== 'invitations' ? (
            <p role="alert" style={{ color: '#991b1b' }}>{error}</p>
          ) : loading ? (
            <p role="status" style={{ color: '#475569' }}>Loading…</p>
          ) : rows.length === 0 ? (
            <div className="mj-empty">
              <p>{EMPTY[tab]}</p>
              {(tab === 'saved' || tab === 'applied') && <Link href="/browse-jobs" className="tp-btn-primary">Find jobs</Link>}
            </div>
          ) : (
            <ul className="mj-list">{rows}</ul>
          )}
        </div>
      </div>
    </div>
  );
}
