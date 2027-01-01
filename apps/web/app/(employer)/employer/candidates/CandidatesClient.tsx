"use client";

// Employer portal "Candidates" (phase 3): "Manage candidates" and "Find candidates".
// - Manage candidates: every application across the employer's jobs (or one job), hiring-stage tabs
//   with counts, search and private interest marks (✓ / ? / ✗).
// - Find candidates: people who applied to the employer's other jobs and fit the selected job
//   (rule-based, no AI).
// - AI ranking: one job's applicants ranked by an advisory AI match score (AiRanking.tsx).
// A candidate opens on their own page (/employer/candidates/<applicationId>).
// Data: GET /api/v1/applications/employer, GET /api/v1/applications/employer/find-candidates,
//       PATCH /api/v1/applications/:id/interest.
// Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MapPin } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { EmployerPageHeader } from "../EmployerShell";
import AiRanking, { AiScoreBadge } from "./AiRanking";
import {
  InterestButtons, Item, STAGES, Stage, daysSince, fmtDate, rememberList, saveMark, stageLabel,
} from "./candidateShared";

type JobOption = { id: string; title: string; location?: string };
type Tab = "manage" | "find" | "ai";
const PAGE_SIZE = 20;

function activity(item: Item) {
  if (item.status !== "PENDING") return stageLabel(item.status);
  const d = daysSince(item.createdAt);
  return d === 0 ? "New application" : `Awaiting review · for ${d} day${d === 1 ? "" : "s"}`;
}

const currentUrl = () => (typeof window === "undefined" ? "/employer/candidates" : `${window.location.pathname}${window.location.search}`);

export default function CandidatesClient() {
  const pathname = usePathname();
  const params = useSearchParams();
  // The selected job and tab live in state, read from the URL on load and whenever a link changes it.
  // Selecting a job only rewrites the URL (history.replaceState): after a direct page load with a query
  // string, useSearchParams did not follow later query-only changes, so it is not the source of truth.
  const urlJobId = params.get("jobId") ?? "";
  const rawTab = params.get("tab");
  const urlTab: Tab = rawTab === "find" || rawTab === "ai" ? rawTab : "manage";
  const [jobId, setJobId] = useState(urlJobId);
  const [tab, setTab] = useState<Tab>(urlTab);
  const [seenUrl, setSeenUrl] = useState(`${urlJobId}|${urlTab}`);
  if (seenUrl !== `${urlJobId}|${urlTab}`) {
    setSeenUrl(`${urlJobId}|${urlTab}`);
    setJobId(urlJobId);
    setTab(urlTab);
  }

  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Job selector options: the employer's jobs (title order)
  useEffect(() => {
    authFetch("/api/v1/jobs/employer/my-jobs?limit=100&sort=title")
      .then((r) => (r.ok ? r.json() : { jobs: [] }))
      .then((d) => setJobs((d.jobs ?? []).map((j: { id: string; title: string; location?: string }) => ({ id: String(j.id), title: j.title, location: j.location }))))
      .catch(() => setJobs([]));
  }, []);

  const go = (next: { jobId?: string; tab?: Tab }) => {
    const qs = new URLSearchParams();
    const j = next.jobId ?? jobId;
    const t = next.tab ?? tab;
    setJobId(j);
    setTab(t);
    if (j) qs.set("jobId", j);
    if (t !== "manage") qs.set("tab", t);
    window.history.replaceState(null, "", `${pathname}${qs.toString() ? `?${qs}` : ""}`);
  };

  const tabHref = (t: Tab) => `/employer/candidates?${new URLSearchParams({ ...(jobId && { jobId }), ...(t !== "manage" && { tab: t }) })}`;

  return (
    <>
      <EmployerPageHeader
        title="Candidates"
        tabs={[
          { href: tabHref("manage"), label: "Manage candidates", active: tab === "manage" },
          { href: tabHref("find"), label: "Find candidates", active: tab === "find" },
          { href: tabHref("ai"), label: "AI ranking", active: tab === "ai" },
        ]}
      />

      <div className="emp-filters">
        <label className="emp-filter-field emp-job-picker">
          <span className="emp-field-label" aria-hidden="true">Job</span>
          <select aria-label="Job" value={jobId} onChange={(e) => go({ jobId: e.target.value })}>
            {tab === "manage" ? <option value="">All jobs</option> : <option value="">Choose a job…</option>}
            {jobId && !jobs.some((j) => j.id === jobId) && <option value={jobId}>Selected job</option>}
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}{j.location ? ` (${j.location})` : ""}</option>)}
          </select>
        </label>
      </div>

      <div aria-live="polite">
        {notice && <p role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "error" ? "emp-error" : "emp-notice"}>{notice.text}</p>}
      </div>

      {tab === "manage" ? (
        <ManageCandidates jobId={jobId} onNotice={setNotice} />
      ) : tab === "find" ? (
        <FindCandidates jobId={jobId} jobTitle={jobs.find((j) => j.id === jobId)?.title} />
      ) : (
        <AiRanking jobId={jobId} jobTitle={jobs.find((j) => j.id === jobId)?.title} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Manage candidates
// ---------------------------------------------------------------------------------------------

function ManageCandidates({ jobId, onNotice }: {
  jobId: string;
  onNotice: (n: { kind: "ok" | "error"; text: string } | null) => void;
}) {
  const [stage, setStage] = useState<"" | Stage>("");
  // ?stage=SHORTLISTED (links from the Home pipeline) opens that hiring stage
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("stage");
    if (STAGES.some((s) => s.value === wanted)) setStage(wanted as Stage);
  }, []);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [interest, setInterest] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Item[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), sort });
    if (jobId) qs.set("jobId", jobId);
    if (stage) qs.set("status", stage);
    if (interest) qs.set("interest", interest);
    if (debounced) qs.set("search", debounced);
    try {
      const res = await authFetch(`/api/v1/applications/employer?${qs}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not load candidates");
      setItems(data.applications);
      setCounts(data.counts ?? {});
      setTotal(data.pagination?.total ?? 0);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load candidates");
      setItems([]);
    }
  }, [jobId, stage, interest, debounced, sort, page]);

  // Loading data when filters change is the purpose of this effect
  useEffect(() => { void load(); }, [load]);

  const mark = async (item: Item, value: "YES" | "MAYBE" | "NO") => {
    const next = await saveMark(item, value);
    if (next === undefined) {
      onNotice({ kind: "error", text: "Could not save your mark. Try again." });
      return;
    }
    setItems((list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, interest: next } : i)));
  };

  // Remember this page of results for "2 of 20" / previous / next on the candidate page
  const open = () => rememberList({ ids: (items ?? []).map((i) => i.id), backHref: currentUrl(), label: "Back to candidates" });

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <>
      {/* Hiring stages with counts */}
      <div role="group" aria-label="Hiring stage" className="emp-stage-tabs">
        {[{ value: "" as const, label: "All" }, ...STAGES].map((s) => (
          <button key={s.value || "ALL"} type="button" aria-pressed={stage === s.value} onClick={() => { setStage(s.value); setPage(1); }}>
            {s.label} <span className="emp-stage-count">{counts[s.value || "ALL"] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="emp-filters">
        <label className="emp-search">
          <input aria-label="Search candidates" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, skill, location" />
        </label>
        <label className="emp-filter-field">
          <select aria-label="Filter by your mark" value={interest} onChange={(e) => { setInterest(e.target.value); setPage(1); }}>
            <option value="">Any mark</option>
            <option value="YES">Shortlist (✓)</option>
            <option value="MAYBE">Maybe (?)</option>
            <option value="NO">Not interested (✗)</option>
            <option value="NONE">Not marked yet</option>
          </select>
        </label>
        <label className="emp-filter-field">
          <select aria-label="Sort candidates" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
            <option value="newest">Sort by: Apply date (newest)</option>
            <option value="oldest">Sort by: Apply date (oldest)</option>
            <option value="ai">Sort by: AI match (best first)</option>
          </select>
        </label>
        <span role="status" className="emp-result-count">{items === null ? "Loading…" : `${total} candidate${total === 1 ? "" : "s"}`}</span>
      </div>

      {error && <p role="alert" className="emp-error">{error}</p>}

      {items !== null && items.length === 0 && !error ? (
        <div className="emp-card emp-empty">
          <h2>No candidates here</h2>
          <p>{counts.ALL ? "Try another stage or remove a filter." : "Applications to your jobs will appear here."}</p>
        </div>
      ) : (
        <ul className="emp-cand-list">
          {(items ?? []).map((item) => (
            <CandidateRow key={item.id} item={item} showJob={!jobId} onOpen={open} onMark={(v) => mark(item, v)} />
          ))}
        </ul>
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Candidate pages" className="emp-pager">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>← Previous</button>
          <span>Showing {from}–{to} of {total}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={to >= total}>Next →</button>
        </nav>
      )}
    </>
  );
}

function CandidateRow({ item, showJob, onOpen, onMark }: { item: Item; showJob: boolean; onOpen: () => void; onMark: (v: "YES" | "MAYBE" | "NO") => void }) {
  const c = item.candidate;
  const href = `/employer/candidates/${item.id}`;
  return (
    <li className="emp-card emp-cand-row">
      <div className="emp-cand-main">
        <Link href={href} className="emp-cand-name" onClick={onOpen}>{c.name}</Link>
        {c.location && <div className="emp-muted"><MapPin size={12} aria-hidden /> {c.location}</div>}
        <div className="emp-muted">Applied {fmtDate(item.createdAt)}</div>
        {showJob && item.job && <div className="emp-muted">For <strong>{item.job.title}</strong></div>}
      </div>
      <div className="emp-cand-exp">
        <div style={{ fontWeight: 700 }}>{c.title || "No desired role yet"}</div>
        {c.yearsOfExperience && <div className="emp-muted">{c.yearsOfExperience} years of experience</div>}
        {c.skills.length > 0 && (
          <ul className="emp-tag-list" aria-label="Skills">
            {c.skills.slice(0, 5).map((s) => <li key={s}>{s}</li>)}
            {c.skills.length > 5 && <li>+{c.skills.length - 5}</li>}
          </ul>
        )}
      </div>
      <div className="emp-cand-activity">
        <span className={`emp-stage-badge emp-stage-${item.status.toLowerCase()}`}>{activity(item)}</span>
        {item.ai && <AiScoreBadge score={item.ai.score} />}
      </div>
      <div className="emp-cand-actions">
        <InterestButtons item={item} onMark={onMark} />
        <Link href={href} className="tp-btn-secondary emp-view-btn" onClick={onOpen} aria-label={`View ${c.name}`}>View</Link>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------
// Find candidates
// ---------------------------------------------------------------------------------------------

function FindCandidates({ jobId, jobTitle }: { jobId: string; jobTitle?: string }) {
  const [matches, setMatches] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    authFetch(`/api/v1/applications/employer/find-candidates?jobId=${encodeURIComponent(jobId)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.message || "Could not find candidates");
        if (alive) { setMatches(d.matches); setError(null); }
      })
      .catch((e) => { if (alive) { setError(e instanceof Error ? e.message : "Could not find candidates"); setMatches([]); } });
    return () => { alive = false; };
  }, [jobId]);

  if (!jobId) {
    return (
      <div className="emp-card emp-empty">
        <h2>Choose a job</h2>
        <p>We will list people who applied to your other jobs and fit the one you choose.</p>
      </div>
    );
  }

  const open = () => rememberList({ ids: (matches ?? []).map((m) => m.id), backHref: currentUrl(), label: "Back to matched candidates" });

  return (
    <>
      <div className="emp-card" style={{ padding: "1rem 1.25rem", marginBottom: "1rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Matched candidates{jobTitle ? ` for ${jobTitle}` : ""}</h2>
        <p className="emp-muted" style={{ margin: "0.3rem 0 0" }}>
          People who applied to your other jobs, ranked by skills, title and experience (no AI). Candidates hidden from talent search
          and people who already applied to this job are not shown. Contact them by email to invite them to apply.
        </p>
      </div>
      {error && <p role="alert" className="emp-error">{error}</p>}
      {matches === null ? (
        <p className="emp-muted" role="status">Looking for matches…</p>
      ) : matches.length === 0 ? (
        <div className="emp-card emp-empty">
          <h2>No matches yet</h2>
          <p>Nobody who applied to your other jobs fits this one. Try Talent search.</p>
        </div>
      ) : (
        <ul className="emp-cand-list">
          {matches.map((m) => (
            <li key={m.id} className="emp-card emp-cand-row">
              <div className="emp-cand-main">
                <Link href={`/employer/candidates/${m.id}`} className="emp-cand-name" onClick={open}>{m.candidate.name}</Link>
                {m.candidate.location && <div className="emp-muted"><MapPin size={12} aria-hidden /> {m.candidate.location}</div>}
                <div className="emp-muted">Applied to {m.match?.appliedTo.join(", ")}</div>
              </div>
              <div className="emp-cand-exp">
                <div style={{ fontWeight: 700 }}>{m.candidate.title || "No desired role yet"}</div>
                {m.candidate.yearsOfExperience && <div className="emp-muted">{m.candidate.yearsOfExperience} years of experience</div>}
                {(m.match?.matchedSkills.length ?? 0) > 0 && (
                  <ul className="emp-tag-list" aria-label="Matching skills">{m.match!.matchedSkills.map((s) => <li key={s}>{s}</li>)}</ul>
                )}
              </div>
              <div className="emp-cand-activity">
                <span className="emp-fit">Fit {m.match?.score}/100</span>
              </div>
              <div className="emp-cand-actions">
                <Link href={`/employer/candidates/${m.id}`} className="tp-btn-secondary emp-view-btn" onClick={open} aria-label={`View ${m.candidate.name}`}>View</Link>
                {m.candidate.email && (
                  <a className="tp-btn-primary emp-view-btn" href={`mailto:${m.candidate.email}?subject=${encodeURIComponent(`Invitation to apply: ${jobTitle ?? "a new role"}`)}`}>Invite by email</a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
