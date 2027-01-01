"use client";

// Employer home (docs/employer-portal.md): greeting with the totals, the hiring pipeline (New,
// Reviewed, Shortlisted, Interviewing, Hired: each count opens the candidates at that stage), the
// applications to review and the recent jobs as plain lists, and small shortcut links.
// Author: Ryan Naidji
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, CalendarDays, FolderOpen, Plus, UserSearch } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { useUser } from "@/contexts/userContext/userContext";

type RecentJob = { id: string; title: string; location: string; status: string; total: number | null; awaiting: number | null };
type Pending = { id: string; createdAt: string; candidate: { name: string }; job: { id: string; title: string } | null };
type Numbers = { openJobs: number | null; awaiting: number | null; interviewing: number | null; applicants: number | null };

const SHORTCUTS = [
  { href: "/employer/talent-search", icon: UserSearch, title: "Talent search", text: "Find people by role, skills and location." },
  { href: "/employer/interviews", icon: CalendarDays, title: "Interviews", text: "Schedule and track interviews." },
  { href: "/employer/analytics", icon: BarChart3, title: "Analytics", text: "See how TriMerge job posts perform." },
  { href: "/employer/tools", icon: FolderOpen, title: "Tools", text: "Helpers to write TriMerge job posts." },
];

async function getJson(path: string) {
  const res = await authFetch(path).catch(() => null);
  return res && res.ok ? res.json() : null;
}

export default function EmployerHome() {
  const { state } = useUser();
  const firstName = state.user?.profile?.firstName;
  const [jobs, setJobs] = useState<RecentJob[] | null>(null);
  const [pending, setPending] = useState<Pending[] | null>(null);
  const [numbers, setNumbers] = useState<Numbers>({ openJobs: null, awaiting: null, interviewing: null, applicants: null });
  // Applications per hiring stage (PENDING, REVIEWED, …, ALL)
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    (async () => {
      // Three small requests: recent jobs with their counts, open job total, applications awaiting review with stage counts
      const [recent, open, apps] = await Promise.all([
        getJson("/api/v1/jobs/employer/my-jobs?page=1&limit=5&sort=newest"),
        getJson("/api/v1/jobs/employer/my-jobs?page=1&limit=1&status=OPEN"),
        getJson("/api/v1/applications/employer?status=PENDING&limit=5"),
      ]);
      if (!alive) return;
      const list: Array<Record<string, unknown> & { candidates?: { total: number; new: number } }> = Array.isArray(recent?.jobs) ? recent.jobs : [];
      setJobs(list.map((j) => ({
        id: String(j.id ?? j._id ?? ""),
        title: String(j.title ?? "Untitled job"),
        location: String(j.location ?? "Remote"),
        status: String(j.status ?? ""),
        total: j.candidates?.total ?? null,
        awaiting: j.candidates?.new ?? null,
      })));
      setPending(Array.isArray(apps?.applications) ? apps.applications : []);
      setCounts(apps?.counts ?? {});
      setNumbers({
        openJobs: open?.pagination?.total ?? null,
        awaiting: apps?.counts?.PENDING ?? null,
        interviewing: apps?.counts?.INTERVIEWING ?? null,
        applicants: apps?.counts?.ALL ?? null,
      });
    })();
    return () => { alive = false; };
  }, []);

  const pipeline = [
    { stage: "PENDING", label: "New" },
    { stage: "REVIEWED", label: "Reviewed" },
    { stage: "SHORTLISTED", label: "Shortlisted" },
    { stage: "INTERVIEWING", label: "Interviewing" },
    { stage: "HIRED", label: "Hired" },
  ];

  return (
    <div className="eh-page">
      <header className="eh-head">
        <div>
          <h1>{firstName ? `Hello, ${firstName}` : "Hello"}</h1>
          <p>
            {numbers.openJobs ?? "–"} open {numbers.openJobs === 1 ? "job" : "jobs"} · {numbers.applicants ?? "–"} {numbers.applicants === 1 ? "application" : "applications"} in total
          </p>
        </div>
        <Link href="/employer/candidates" className="tp-btn-secondary">Review candidates</Link>
      </header>

      {/* Hiring pipeline: each stage opens the candidates at that stage */}
      <section aria-labelledby="eh-pipeline-title" className="eh-pipeline">
        <h2 id="eh-pipeline-title" className="sr-only">Hiring pipeline</h2>
        <ol>
          {pipeline.map((p) => {
            const value = counts[p.stage];
            return (
              <li key={p.stage}>
                <Link href={`/employer/candidates?stage=${p.stage}`} className={p.stage === "PENDING" && value ? "is-attention" : undefined}>
                  <strong>{value ?? "–"}</strong>
                  <span>{p.label}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="eh-columns">
        <section className="eh-block" aria-labelledby="eh-pending">
          <div className="eh-block-head">
            <h2 id="eh-pending">To review</h2>
            <Link href="/employer/candidates?stage=PENDING">See all <ArrowRight size={15} aria-hidden /></Link>
          </div>
          {pending === null ? (
            <p className="eh-muted">Loading applications…</p>
          ) : pending.length === 0 ? (
            <p className="eh-muted">You are up to date: no application is waiting for a review.</p>
          ) : (
            <ul className="eh-list">
              {pending.map((a) => (
                <li key={a.id}>
                  <span className="eh-row-main">
                    <Link href={`/employer/candidates/${a.id}`}><strong>{a.candidate.name}</strong></Link>
                    <span>{a.job?.title ?? "A job"} · {new Date(a.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  </span>
                  <Link href={`/employer/candidates/${a.id}`} className="eh-row-link">Review<span className="sr-only"> {a.candidate.name}</span></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="eh-block" aria-labelledby="eh-jobs">
          <div className="eh-block-head">
            <h2 id="eh-jobs">Your jobs</h2>
            <Link href="/employer/jobs">All jobs <ArrowRight size={15} aria-hidden /></Link>
          </div>
          {jobs === null ? (
            <p className="eh-muted">Loading your jobs…</p>
          ) : jobs.length === 0 ? (
            <div className="eh-empty">
              <p>No jobs yet. Post the first TriMerge opening to start receiving applications.</p>
              <Link href="/employer/jobs/new" className="tp-btn-primary"><Plus size={17} aria-hidden /> Post a job</Link>
            </div>
          ) : (
            <ul className="eh-list">
              {jobs.map((j) => (
                <li key={j.id}>
                  <span className="eh-row-main">
                    <Link href={`/employer/candidates?jobId=${encodeURIComponent(j.id)}`}><strong>{j.title}</strong></Link>
                    <span>{j.location}{j.status === "DRAFT" ? " · Draft" : j.status === "CLOSED" ? " · Closed" : ""}</span>
                  </span>
                  <span className="eh-job-counts">
                    <span className={j.awaiting ? "eh-new" : undefined}>{j.awaiting ?? "–"} new</span>
                    <span>{j.total ?? "–"} total</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <nav className="eh-shortcuts" aria-label="Shortcuts">
        {SHORTCUTS.map(({ href, icon: Icon, title }) => (
          <Link key={href} href={href}><Icon size={16} aria-hidden /> {title}</Link>
        ))}
      </nav>
    </div>
  );
}
