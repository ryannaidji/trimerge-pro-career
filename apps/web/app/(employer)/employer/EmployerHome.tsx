"use client";

// Employer home (docs/brand-redesign.md): greeting with the two main actions, key numbers,
// applications awaiting review and recent job posts, and shortcuts to the other sections.
// Author: Ryan Naidji
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, BriefcaseBusiness, CalendarDays, Clock, FolderOpen, Plus, UserSearch, Users } from "lucide-react";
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
      setNumbers({
        openJobs: open?.pagination?.total ?? null,
        awaiting: apps?.counts?.PENDING ?? null,
        interviewing: apps?.counts?.INTERVIEWING ?? null,
        applicants: apps?.counts?.ALL ?? null,
      });
    })();
    return () => { alive = false; };
  }, []);

  const stats = [
    { label: "Open jobs", value: numbers.openJobs, href: "/employer/jobs" },
    { label: "Awaiting review", value: numbers.awaiting, href: "/employer/candidates", highlight: true },
    { label: "Interviewing", value: numbers.interviewing, href: "/employer/candidates" },
    { label: "Applications in total", value: numbers.applicants, href: "/employer/candidates" },
  ];

  return (
    <div className="eh-page">
      <header className="eh-head">
        <div>
          <h1>{firstName ? `Good to see you, ${firstName}` : "Good to see you"}</h1>
          <p>Here is what needs your attention in TriMerge hiring today.</p>
        </div>
        <div className="eh-head-actions">
          <Link href="/employer/candidates" className="tp-btn-secondary">Review candidates</Link>
          <Link href="/employer/jobs/new" className="tp-btn-primary"><Plus size={17} aria-hidden /> Post a job</Link>
        </div>
      </header>

      <section aria-label="Key numbers">
        <ul className="eh-stats">
          {stats.map((s) => (
            <li key={s.label}>
              <Link href={s.href} className={`eh-stat${s.highlight ? " eh-stat--gold" : ""}`}>
                <strong>{s.value ?? "–"}</strong>
                <span>{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="eh-columns">
        <div className="eh-main">
          <section className="emp-card eh-panel" aria-labelledby="eh-pending">
            <div className="eh-panel-head">
              <h2 id="eh-pending">Awaiting your review</h2>
              <Link href="/employer/candidates">All candidates <ArrowRight size={15} aria-hidden /></Link>
            </div>
            {pending === null ? (
              <p className="eh-muted">Loading applications…</p>
            ) : pending.length === 0 ? (
              <p className="eh-muted">You are up to date: no application is waiting for a review.</p>
            ) : (
              <ul className="eh-rows">
                {pending.map((a) => (
                  <li key={a.id}>
                    <span className="eh-avatar" aria-hidden="true">{a.candidate.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
                    <span className="eh-row-main">
                      <strong>{a.candidate.name}</strong>
                      <span>Applied to {a.job?.title ?? "a job"} · {new Date(a.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                    </span>
                    <Link href={`/employer/candidates/${a.id}`} className="eh-row-link">Review<span className="sr-only"> {a.candidate.name}</span></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="emp-card eh-panel" aria-labelledby="eh-jobs">
            <div className="eh-panel-head">
              <h2 id="eh-jobs">Recent job posts</h2>
              <Link href="/employer/jobs">All jobs <ArrowRight size={15} aria-hidden /></Link>
            </div>
            {jobs === null ? (
              <p className="eh-muted">Loading your jobs…</p>
            ) : jobs.length === 0 ? (
              <div className="emp-empty">
                <h3>No jobs yet</h3>
                <p>Post the first TriMerge opening to start receiving applications.</p>
                <Link href="/employer/jobs/new" className="tp-btn-primary">Post a job</Link>
              </div>
            ) : (
              <ul className="eh-rows">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <span className="eh-job-icon" aria-hidden="true"><BriefcaseBusiness size={17} /></span>
                    <span className="eh-row-main">
                      <Link href={`/employer/candidates?jobId=${encodeURIComponent(j.id)}`}><strong>{j.title}</strong></Link>
                      <span>{j.location}{j.status === "DRAFT" ? " · Draft" : j.status === "CLOSED" ? " · Closed" : ""}</span>
                    </span>
                    <span className="eh-job-counts">
                      <span><Users size={14} aria-hidden /> {j.total ?? "–"}<span className="sr-only"> candidates</span></span>
                      <span className={j.awaiting ? "eh-new" : undefined}><Clock size={14} aria-hidden /> {j.awaiting ?? "–"} new</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="emp-card eh-panel eh-side" aria-labelledby="eh-shortcuts">
          <h2 id="eh-shortcuts">Shortcuts</h2>
          <ul>
            {SHORTCUTS.map(({ href, icon: Icon, title, text }) => (
              <li key={href}>
                <Link href={href}>
                  <span className="eh-job-icon" aria-hidden="true"><Icon size={17} /></span>
                  <span className="eh-row-main">
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
