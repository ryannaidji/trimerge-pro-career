"use client";

// Employer home (Indeed "Employer home" pattern): welcome, key numbers, recent job activity
// and one card per section of the portal.
// Author: Ryan Naidji
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, BriefcaseBusiness, CalendarDays, Clock, FolderOpen, UserSearch, Users } from "lucide-react";
import EmployerOverview from "@/app/components/ui/EmployerOverview";
import { authFetch } from "@/app/util/session";
import { useUser } from "@/contexts/userContext/userContext";

type RecentJob = { id: string; title: string; location: string; status: string; total: number | null; awaiting: number | null };

const SECTIONS = [
  { icon: BriefcaseBusiness, title: "Jobs", text: "Post, edit and manage your job posts.", links: [{ href: "/employer/jobs/new", label: "Post a job" }, { href: "/employer/jobs", label: "View your jobs" }] },
  { icon: UserSearch, title: "Talent search", text: "Search candidate profiles by role, skills and location.", links: [{ href: "/employer/talent-search", label: "Search candidates" }] },
  { icon: Users, title: "Candidates", text: "Review the people who applied to your jobs and update their status.", links: [{ href: "/employer/candidates", label: "Review candidates" }] },
  { icon: CalendarDays, title: "Interviews", text: "Schedule and track interviews with candidates.", links: [{ href: "/employer/interviews", label: "See interviews" }] },
  { icon: BarChart3, title: "Analytics", text: "See how your job posts perform.", links: [{ href: "/employer/analytics", label: "Go to analytics" }] },
  { icon: FolderOpen, title: "Tools", text: "Helpful tools to write job posts and manage your company.", links: [{ href: "/employer/tools", label: "Open tools" }] },
];

export default function EmployerHome() {
  const { state } = useUser();
  const firstName = state.user?.profile?.firstName;
  const [jobs, setJobs] = useState<RecentJob[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await authFetch("/api/v1/jobs/employer/my-jobs?page=1&limit=4");
        const data = res.ok ? await res.json() : { jobs: [] };
        const list: Array<Record<string, unknown>> = Array.isArray(data?.jobs) ? data.jobs : [];
        const withCounts = await Promise.all(list.map(async (j) => {
          const id = String(j.id ?? j._id ?? "");
          let total: number | null = null;
          let awaiting: number | null = null;
          try {
            const r = await authFetch(`/api/v1/applications/job/${encodeURIComponent(id)}?page=1&limit=100`);
            if (r.ok) {
              const d = await r.json();
              const apps: Array<{ status?: string }> = Array.isArray(d?.applications) ? d.applications : [];
              total = d?.pagination?.total ?? apps.length;
              awaiting = apps.filter((a) => a.status === "PENDING").length;
            }
          } catch { /* counts stay unknown */ }
          return { id, title: String(j.title ?? "Untitled job"), location: String(j.location ?? "Remote"), status: String(j.status ?? ""), total, awaiting };
        }));
        if (alive) setJobs(withCounts);
      } catch {
        if (alive) setJobs([]);
      }
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div style={{ display: "grid", gap: "1.75rem" }}>
      <div>
        <p style={{ margin: 0, color: "#595959", fontWeight: 600 }}>Employer home</p>
        <h1 style={{ margin: "0.5rem 0 0", fontSize: "2rem", fontWeight: 400, color: "#2d2d2d" }}>
          Welcome{firstName ? <>, <strong style={{ fontWeight: 800 }}>{firstName}</strong></> : null}
        </h1>
      </div>

      <EmployerOverview />

      <section aria-labelledby="recent-jobs-heading">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", gap: "1rem" }}>
          <h2 id="recent-jobs-heading" style={{ margin: 0, fontSize: "1.05rem" }}>Recent job activity</h2>
          <Link href="/employer/jobs" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontWeight: 700, color: "var(--tp-primary)", textDecoration: "none" }}>
            View all jobs <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        {jobs === null ? (
          <p style={{ color: "#595959" }}>Loading your jobs…</p>
        ) : jobs.length === 0 ? (
          <div className="emp-card emp-empty">
            <h2>No jobs yet</h2>
            <p>Post your first job to start receiving applications.</p>
            <Link href="/employer/jobs/new" className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Post a job</Link>
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(15rem, 1fr))", gap: "1rem" }}>
            {jobs.map((j) => (
              <li key={j.id} className="emp-card" style={{ padding: "1rem 1.1rem", display: "grid", gap: "0.45rem", alignContent: "start" }}>
                <Link href={`/employer/candidates?jobId=${encodeURIComponent(j.id)}`} style={{ fontWeight: 700, color: "#2d2d2d" }}>{j.title}</Link>
                <span style={{ fontSize: "0.85rem", color: "#595959" }}>{j.location}{j.status === "DRAFT" ? " · Draft" : j.status === "CLOSED" ? " · Closed" : ""}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.88rem" }}>
                  <Users size={15} aria-hidden /> {j.total ?? "–"} candidate{j.total === 1 ? "" : "s"}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.88rem" }}>
                  <Clock size={15} aria-hidden /> {j.awaiting ?? "–"} awaiting review
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sections-heading">
        <h2 id="sections-heading" className="sr-only">Sections</h2>
        <ul className="emp-card-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {SECTIONS.map(({ icon: Icon, title, text, links }) => (
            <li key={title} className="emp-card" style={{ padding: "1.4rem 1.5rem", display: "grid", gap: "0.9rem", alignContent: "start" }}>
              <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "1.02rem" }}>
                <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 10, background: "#eef4ff", color: "var(--tp-primary)", display: "grid", placeItems: "center" }}><Icon size={19} /></span>
                {title}
              </h3>
              <p style={{ margin: 0, color: "#595959", fontSize: "0.92rem", lineHeight: 1.55, borderTop: "1px solid #e4e2e0", paddingTop: "0.9rem" }}>{text}</p>
              <div style={{ display: "grid", gap: "0.5rem", borderTop: "1px solid #e4e2e0", paddingTop: "0.9rem" }}>
                {links.map((l) => (
                  <Link key={l.href} href={l.href} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontWeight: 700, color: "var(--tp-primary)", textDecoration: "none", fontSize: "0.92rem" }}>
                    {l.label} <ArrowRight size={15} aria-hidden />
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
