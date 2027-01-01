"use client"

// Find jobs: a navy banner with the "What / Where" search, the filter pills under it, then the
// jobs on the left and the selected job's full description on the right. On phones a job opens
// full screen. See docs/browse-jobs-layout.md. Author: Ryan Naidji
import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Search, MapPin, X } from 'lucide-react';
import { authFetch } from '@/app/util/session';
import SlowRequestNotice from '@/app/components/ui/SlowRequestNotice';
import { JOB_DEPARTMENTS } from '@/app/util/departments';
import { JobDetails, jobPay, postedAgo, type JobDetail } from '@/app/components/ui/JobDetails';
import { JOB_TYPE_OPTIONS, labelOf } from '@/app/util/jobPostOptions';
import { ApplicationWizard } from '@/app/components/ui/ApplicationWizard';
import FilterDropdown from '@/app/components/ui/FilterDropdown';
import { useGetJobs } from '@/hooks/useGetJobs';
import { useGetPublicJobs } from '@/hooks/useGetPublicJobs';
import { useUser } from '@/contexts/userContext/userContext';
import LocationAutocomplete from '@/app/components/ui/LocationAutocomplete';
import { locateUser } from '@/app/util/userLocation';

// Filter choices (docs/job-search-filters.md). Empty value = no filter.
type Option = { value: string; label: string };
const DATE_FILTERS: Option[] = [
  { value: '1', label: 'Last 24 hours' }, { value: '3', label: 'Last 3 days' }, { value: '7', label: 'Last 7 days' }, { value: '14', label: 'Last 14 days' },
];
const DISTANCE_OPTIONS: Option[] = [
  { value: '0', label: 'Exact location only' },
  ...[5, 10, 25, 50, 100].map((n) => ({ value: String(n), label: `Within ${n} miles` })),
];
const PAY_OPTIONS: Option[] = [30000, 50000, 75000, 100000, 125000, 150000].map((n) => ({ value: String(n), label: `$${n.toLocaleString('en-US')}+ a year` }));
const JOB_TYPE_FILTERS: Option[] = [
  { value: 'FULL_TIME', label: 'Full-time' }, { value: 'PART_TIME', label: 'Part-time' }, { value: 'CONTRACT', label: 'Contract' },
  { value: 'TEMPORARY', label: 'Temporary' }, { value: 'INTERNSHIP', label: 'Internship' },
];
const EXPERIENCE_FILTERS: Option[] = [
  { value: 'NO_EXPERIENCE', label: 'No experience needed' }, { value: 'ENTRY', label: 'Entry level' },
  { value: 'MID', label: 'Mid level' }, { value: 'SENIOR', label: 'Senior level' },
];

type Job = JobDetail & { _id: string; title: string; status?: string; department?: string };

// Two columns from 900px wide; read with useSyncExternalStore so the first render matches the server
const WIDE = '(min-width: 900px)';
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

const jobsIn = (res: unknown) => (res && typeof res === 'object' && Array.isArray((res as { jobs?: unknown }).jobs))
  ? (res as { jobs: unknown[] }).jobs as Job[]
  : [];
const totalIn = (res: unknown) => (res as { pagination?: { total?: number } } | null)?.pagination?.total ?? null;
const jobId = (j: Job) => String(j._id ?? j.id);

function BrowseJobs() {
  const { state } = useUser();
  const { fetchJobs } = useGetJobs();
  const { fetchJobs: fetchPublicJobs, fetchJobById } = useGetPublicJobs();

  // What the user types, and what is searched: results follow the typing after a short pause
  const [whatInput, setWhatInput] = useState('');
  const [whereInput, setWhereInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [locationTerm, setLocationTerm] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterPay, setFilterPay] = useState('');
  const [filterRadius, setFilterRadius] = useState('');
  const [filterExperience, setFilterExperience] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [sort, setSort] = useState<'relevance' | 'date'>('relevance');
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');

  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobTotal, setJobTotal] = useState<number | null>(null);
  const [jobPage, setJobPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applyingToJob, setApplyingToJob] = useState<Job | null>(null);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const isWide = useWide();
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerHeading = useRef<HTMLHeadingElement>(null);

  // Only open jobs belong here: the signed-in endpoint also returns drafts and closed jobs
  const jobQuery = useMemo(() => ({
    limit: 50,
    status: 'OPEN',
    search: searchTerm.trim() || undefined,
    location: locationTerm.trim() || undefined,
    department: filterDepartment || undefined,
    employmentType: filterType || undefined,
    payMin: filterPay ? Number(filterPay) : undefined,
    radius: filterRadius && locationTerm.trim() ? Number(filterRadius) : undefined,
    experienceLevel: filterExperience || undefined,
    postedWithin: filterDate ? Number(filterDate) : undefined,
    sort: sort === 'date' ? ('date' as const) : undefined,
  }), [searchTerm, locationTerm, filterDepartment, filterType, filterPay, filterRadius, filterExperience, filterDate, sort]);

  // q / where / sector / details come from the home page and from shared job links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') ?? '';
    const where = params.get('where') ?? '';
    const sector = params.get('sector') ?? '';
    setWhatInput(q); setSearchTerm(q);
    setWhereInput(where); setLocationTerm(where);
    if (JOB_DEPARTMENTS.some((d) => d.value === sector)) setFilterDepartment(sector);
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoadingJobs(true);
      setJobPage(1);
      const params = { ...jobQuery, page: 1 };
      let res = await (state.user ? fetchJobs(params) : fetchPublicJobs(params));
      // A signed-in call that returns nothing falls back to the public list
      if (state.user && jobsIn(res).length === 0) res = await fetchPublicJobs(params);
      if (!mounted) return;
      setJobs(jobsIn(res));
      setSelectedJob(null); // a new search starts on its first job
      setJobTotal(totalIn(res) ?? 0);
      setLoadingJobs(false);
    };
    load();
    return () => { mounted = false; };
  }, [state.user, jobQuery, fetchJobs, fetchPublicJobs]);

  const loadMoreJobs = async () => {
    setLoadingMore(true);
    const next = jobPage + 1;
    const res = await (state.user ? fetchJobs({ ...jobQuery, page: next }) : fetchPublicJobs({ ...jobQuery, page: next }));
    setJobs((current) => {
      const seen = new Set((current ?? []).map(jobId));
      return [...(current ?? []), ...jobsIn(res).filter((j) => !seen.has(jobId(j)))];
    });
    setJobPage(next);
    setLoadingMore(false);
  };

  // Jobs this candidate already applied to; refreshed when the application form closes
  const isTalent = state.user?.accountType === 'TALENT';
  useEffect(() => {
    if (!isTalent || applyingToJob) return;
    let mounted = true;
    authFetch('/api/v1/applications/my-applications?limit=50')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { applications?: { jobId?: string | { _id?: string }; job?: { id?: string; _id?: string } | null }[] } | null) => {
        if (!mounted || !data) return;
        setAppliedIds(new Set((data.applications ?? []).map((a) => String(
          (typeof a.jobId === 'string' ? a.jobId : a.jobId?._id) ?? a.job?.id ?? a.job?._id
        ))));
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [isTalent, applyingToJob]);

  // ?details=<id> opens that job, fetching it directly when it is not in the loaded list
  useEffect(() => {
    const details = new URLSearchParams(window.location.search).get('details');
    if (!details || jobs === null) return;
    const found = jobs.find((j) => jobId(j) === details);
    if (found) { setTimeout(() => setSelectedJob(found), 0); return; }
    let cancelled = false;
    fetchJobById(details).then((job) => { if (!cancelled && job) setSelectedJob(job as Job); });
    return () => { cancelled = true; };
  }, [jobs, fetchJobById]);

  // Wide screens always show a job on the right: the one picked, or the first of the list
  const shownJob = selectedJob ?? (isWide ? jobs?.[0] ?? null : null);

  // Phones: the details open full screen in a native modal <dialog> (focus moves into it,
  // Escape closes it and focus goes back to the job that opened it)
  const sheetOpen = !isWide && !!selectedJob;
  useEffect(() => {
    const d = drawer.current;
    if (!d) return;
    if (sheetOpen && !d.open) {
      d.showModal();
      drawerHeading.current?.focus();
    }
    if (!sheetOpen && d.open) d.close();
  }, [sheetOpen]);

  // Fetch the full job before opening the form so its application questions are present.
  // On phones the details close first: the form opens above the page.
  async function handleApply() {
    if (!shownJob) return;
    const job = shownJob;
    if (!isWide) setSelectedJob(null);
    const full = await fetchJobById(jobId(job));
    setApplyingToJob((full as Job) ?? job);
  }

  // Live search: 300 ms after the user stops typing (Search / Enter search at once)
  useEffect(() => {
    const t = setTimeout(() => { setSearchTerm(whatInput); setLocationTerm(whereInput); }, 300);
    return () => clearTimeout(t);
  }, [whatInput, whereInput]);

  // "Your location": browser position -> nearest city, then search there
  async function searchNearMe() {
    setLocating(true);
    setLocateError('');
    try {
      const label = await locateUser();
      setWhereInput(label);
      setLocationTerm(label);
    } catch (err) {
      setLocateError(err instanceof Error ? err.message : 'We could not find your location.');
    } finally {
      setLocating(false);
    }
  }

  // Distance works without a city: it then uses the user's location
  function chooseDistance(value: string) {
    setFilterRadius(value);
    if (value && !locationTerm.trim()) void searchNearMe();
  }

  function search(e: React.FormEvent) {
    e.preventDefault();
    setSearchTerm(whatInput);
    setLocationTerm(whereInput);
  }

  function clearFilters() {
    setFilterDepartment(''); setFilterType(''); setFilterPay(''); setFilterRadius(''); setFilterExperience(''); setFilterDate('');
  }
  function clearAll() {
    setWhatInput(''); setWhereInput(''); setSearchTerm(''); setLocationTerm('');
    clearFilters();
  }

  const activeFilters = [filterDepartment, filterType, filterPay, filterRadius, filterExperience, filterDate].filter(Boolean).length;
  const hasSearch = !!(searchTerm || locationTerm || activeFilters);
  const total = jobTotal ?? jobs?.length ?? 0;
  // "AI jobs in Miami, FL", "Jobs in Miami, FL", "AI jobs" or "All jobs"
  const what = searchTerm.trim();
  const where = locationTerm.trim();
  const resultsTitle = what && where ? `${what} jobs in ${where}` : what ? `${what} jobs` : where ? `Jobs in ${where}` : 'All jobs';

  // Up and down arrows move through the jobs and show each one (wide screens: on the right)
  function onListKey(e: React.KeyboardEvent<HTMLUListElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.bjx-title button'));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    const next = buttons[Math.min(buttons.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1)))];
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    if (isWide) next.click();
  }

  return (
    <div className="flex-1" style={{ minHeight: '90vh' }}>
      <section className="bjx-hero">
        <div className="tp-container bjx-hero-inner">
          <h1>Find your next role at TriMerge</h1>
          <form className="bj-search" role="search" onSubmit={search}>
            <label className="bj-search-field">
              <Search size={20} aria-hidden="true" />
              <span className="sr-only">What</span>
              <input type="text" placeholder="Job title or keywords" value={whatInput} onChange={(e) => setWhatInput(e.target.value)} />
            </label>
            <div className="bj-search-field">
              <MapPin size={20} aria-hidden="true" />
              <LocationAutocomplete label="Where" placeholder="City, state, or remote" value={whereInput} onChange={setWhereInput} onUseMyLocation={() => { void searchNearMe(); }} locating={locating} />
            </div>
            <button type="submit" className="tp-btn-primary bj-search-btn">Search</button>
          </form>
          <p role="status" className="bjx-locate">{locating ? 'Finding your location…' : locateError}</p>
        </div>
      </section>

      <div className="tp-container bjx-body">
        <div className="bjx-toolbar">
          <FilterDropdown label="Pay" anyLabel="Any pay" value={filterPay} onChange={setFilterPay} options={PAY_OPTIONS} />
          <FilterDropdown label="Distance" anyLabel="Any distance" value={filterRadius} onChange={chooseDistance} options={DISTANCE_OPTIONS} />
          <FilterDropdown label="Job type" anyLabel="All job types" value={filterType} onChange={setFilterType} options={JOB_TYPE_FILTERS} />
          <FilterDropdown label="Experience level" anyLabel="Any experience" value={filterExperience} onChange={setFilterExperience} options={EXPERIENCE_FILTERS} />
          <FilterDropdown label="Date posted" anyLabel="Any time" value={filterDate} onChange={setFilterDate} options={DATE_FILTERS} />
          <FilterDropdown label="Sector" anyLabel="All sectors" value={filterDepartment} onChange={setFilterDepartment} options={JOB_DEPARTMENTS.map((d) => ({ value: d.value, label: d.label }))} />
          {activeFilters > 0 && <button type="button" className="bjx-link" onClick={clearFilters}>Clear filters</button>}
        </div>

        {/* No job to show: one centered column instead of the list + details split */}
        <div className={`bjx-split${!loadingJobs && (jobs ?? []).length === 0 ? ' is-empty' : ''}`}>
          <section className="bjx-results" aria-labelledby="bjx-results-title">
            <div className="bjx-results-head">
              <div className="bjx-heading">
                <h2 id="bjx-results-title" className="bjx-results-title">{resultsTitle}</h2>
                {!loadingJobs && <p className="bjx-count" role="status">{total} {total === 1 ? 'job' : 'jobs'}</p>}
              </div>
              <label className="bjx-sort">
                <span>Sort by</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as 'relevance' | 'date')}>
                  <option value="relevance">Most relevant</option>
                  <option value="date">Newest</option>
                </select>
              </label>
            </div>

            {loadingJobs ? (
              <div role="status" className="bjx-empty">
                <span>Loading…</span>
                <SlowRequestNotice active={loadingJobs} />
              </div>
            ) : (jobs ?? []).length === 0 ? (
              <div role="status" className="bjx-empty bjx-none">
                <p style={{ margin: 0 }}>No jobs found.</p>
                {hasSearch && <button type="button" className="tp-btn-secondary" onClick={clearAll}>Clear search and filters</button>}
              </div>
            ) : (
              <ul className="bjx-list" onKeyDown={onListKey}>
                {(jobs ?? []).map((job) => {
                  const pay = jobPay(job);
                  const type = job.employmentType ? labelOf(JOB_TYPE_OPTIONS, job.employmentType) : '';
                  const applied = appliedIds.has(jobId(job));
                  const selected = !!shownJob && jobId(shownJob) === jobId(job);
                  const tags = [type, pay].filter(Boolean);
                  return (
                    <li key={jobId(job)} className={`bjx-row${selected ? ' is-selected' : ''}`}>
                      <div className="bjx-row-top">
                        <h3 className="bjx-title">
                          <button type="button" onClick={() => setSelectedJob(job)} aria-current={selected ? 'true' : undefined}>{job.title}</button>
                        </h3>
                        {applied && <span className="bjx-applied">Applied</span>}
                      </div>
                      {job.location && <p className="bjx-meta">{job.location}</p>}
                      {(tags.length > 0 || job.createdAt) && (
                        <div className="bjx-foot">
                          {tags.length > 0 && (
                            <ul className="bjx-tags" aria-label="Job type and pay">
                              {tags.map((t) => <li key={t} className="bjx-tag">{t}</li>)}
                            </ul>
                          )}
                          {job.createdAt && <span className="bjx-posted">{postedAgo(job.createdAt)}</span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!loadingJobs && (jobs?.length ?? 0) < (jobTotal ?? 0) && (
              <button type="button" onClick={() => { void loadMoreJobs(); }} disabled={loadingMore} className="tp-btn-secondary bjx-more">
                {loadingMore ? 'Loading…' : 'Load more jobs'}
              </button>
            )}
          </section>

          {isWide && shownJob && !loadingJobs && (
            <aside key={jobId(shownJob)} className="bjx-pane" aria-label="Job details">
              <JobDetails job={shownJob} applied={appliedIds.has(jobId(shownJob))} onApply={() => { void handleApply(); }} />
            </aside>
          )}
        </div>
      </div>

      {/* Phones: the job's details full screen */}
      <dialog ref={drawer} className="bjx-drawer" aria-label="Job details" onClose={() => setSelectedJob(null)}>
        {sheetOpen && selectedJob && (
          <div className="bjx-drawer-box">
            <button type="button" className="bjx-drawer-close" onClick={() => setSelectedJob(null)} aria-label="Close job details">
              <X size={22} aria-hidden="true" />
            </button>
            <JobDetails ref={drawerHeading} job={selectedJob} applied={appliedIds.has(jobId(selectedJob))} onApply={() => { void handleApply(); }} />
          </div>
        )}
      </dialog>

      {applyingToJob && (
        <ApplicationWizard
          job={applyingToJob as React.ComponentProps<typeof ApplicationWizard>['job']}
          onClose={() => setApplyingToJob(null)}
        />
      )}
    </div>
  );
}

export default BrowseJobs;
