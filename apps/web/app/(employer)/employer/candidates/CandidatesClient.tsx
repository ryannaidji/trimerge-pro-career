"use client";

// Employer portal "Candidates" (phase 3, inspired by Indeed "Manage candidates" / "Find candidates").
// - Manage candidates: every application across the employer's jobs (or one job), hiring-stage tabs
//   with counts, search, private interest marks (✓ / ? / ✗), detail panel with the status control.
// - Find candidates: people who applied to the employer's other jobs and fit the selected job
//   (rule-based, no AI).
// Data: GET /api/v1/applications/employer, GET /api/v1/applications/employer/find-candidates,
//       PATCH /api/v1/applications/:id/interest, PATCH /api/v1/applications/:id/status.
// Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Check, HelpCircle, Mail, MapPin, Phone, X } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { openProtectedFile } from "@/app/util/files";
import { EmployerPageHeader } from "../EmployerShell";

export type Stage = "PENDING" | "REVIEWED" | "SHORTLISTED" | "INTERVIEWING" | "REJECTED" | "HIRED";
type Interest = "YES" | "MAYBE" | "NO";

export const STAGES: { value: Stage; label: string }[] = [
  { value: "PENDING", label: "New" },
  { value: "REVIEWED", label: "Reviewed" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "INTERVIEWING", label: "Interviewing" },
  { value: "REJECTED", label: "Not selected" },
  { value: "HIRED", label: "Hired" },
];
const stageLabel = (s: string) => STAGES.find((x) => x.value === s)?.label ?? s;

const INTERESTS: { value: Interest; label: string; icon: typeof Check }[] = [
  { value: "YES", label: "Shortlist", icon: Check },
  { value: "MAYBE", label: "Maybe", icon: HelpCircle },
  { value: "NO", label: "Not interested", icon: X },
];

type Item = {
  id: string;
  status: Stage;
  interest: Interest | null;
  createdAt: string;
  coverLetter?: string;
  resumeFileUrl?: string;
  coverLetterFileUrl?: string;
  isUsCitizen?: boolean;
  job: { id: string; title: string; location: string } | null;
  candidate: {
    id: string | null; name: string; email?: string; title: string; location: string; yearsOfExperience: string;
    skills: string[]; summary: string; phoneNumber?: string; linkedinUrl?: string; portfolioUrl?: string;
  };
  match?: { score: number; matchedSkills: string[]; appliedTo: string[] };
};

type JobOption = { id: string; title: string; location?: string };
const PAGE_SIZE = 20;

const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function activity(item: Item) {
  if (item.status !== "PENDING") return stageLabel(item.status);
  const d = daysSince(item.createdAt);
  return d === 0 ? "New application" : `Awaiting review · for ${d} day${d === 1 ? "" : "s"}`;
}

export default function CandidatesClient() {
  const pathname = usePathname();
  const params = useSearchParams();
  // The selected job and tab live in state, read from the URL on load and whenever a link changes it.
  // Selecting a job only rewrites the URL (history.replaceState): after a direct page load with a query
  // string, useSearchParams did not follow later query-only changes, so it is not the source of truth.
  const urlJobId = params.get("jobId") ?? "";
  const urlTab = params.get("tab") === "find" ? "find" : "manage";
  const [jobId, setJobId] = useState(urlJobId);
  const [tab, setTab] = useState<"manage" | "find">(urlTab);
  const [seenUrl, setSeenUrl] = useState(`${urlJobId}|${urlTab}`);
  if (seenUrl !== `${urlJobId}|${urlTab}`) {
    setSeenUrl(`${urlJobId}|${urlTab}`);
    setJobId(urlJobId);
    setTab(urlTab);
  }

  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Job selector options: the employer's jobs (title order)
  useEffect(() => {
    authFetch("/api/v1/jobs/employer/my-jobs?limit=100&sort=title")
      .then((r) => (r.ok ? r.json() : { jobs: [] }))
      .then((d) => setJobs((d.jobs ?? []).map((j: { id: string; title: string; location?: string }) => ({ id: String(j.id), title: j.title, location: j.location }))))
      .catch(() => setJobs([]));
  }, []);

  const go = (next: { jobId?: string; tab?: "manage" | "find" }) => {
    const qs = new URLSearchParams();
    const j = next.jobId ?? jobId;
    const t = next.tab ?? tab;
    setJobId(j);
    setTab(t);
    if (j) qs.set("jobId", j);
    if (t === "find") qs.set("tab", "find");
    window.history.replaceState(null, "", `${pathname}${qs.toString() ? `?${qs}` : ""}`);
  };

  const tabHref = (t: string) => `/employer/candidates?${new URLSearchParams({ ...(jobId && { jobId }), ...(t === "find" && { tab: "find" }) })}`;

  return (
    <>
      <EmployerPageHeader
        title="Candidates"
        tabs={[
          { href: tabHref("manage"), label: "Manage candidates", active: tab === "manage" },
          { href: tabHref("find"), label: "Find candidates", active: tab === "find" },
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
        <ManageCandidates jobId={jobId} onNotice={setNotice} selected={selected} setSelected={setSelected} />
      ) : (
        <FindCandidates jobId={jobId} jobTitle={jobs.find((j) => j.id === jobId)?.title} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Manage candidates
// ---------------------------------------------------------------------------------------------

function ManageCandidates({ jobId, onNotice, selected, setSelected }: {
  jobId: string;
  onNotice: (n: { kind: "ok" | "error"; text: string } | null) => void;
  selected: Item | null;
  setSelected: (i: Item | null) => void;
}) {
  const [stage, setStage] = useState<"" | Stage>("");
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

  const replaceItem = (next: Item) => {
    setItems((list) => (list ?? []).map((i) => (i.id === next.id ? next : i)));
    if (selected?.id === next.id) setSelected(next);
  };

  const mark = async (item: Item, value: Interest) => {
    const next = item.interest === value ? null : value; // clicking the active mark clears it
    replaceItem({ ...item, interest: next });
    const res = await authFetch(`/api/v1/applications/${item.id}/interest`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ interest: next }),
    }).catch(() => null);
    if (!res || !res.ok) {
      replaceItem(item);
      onNotice({ kind: "error", text: "Could not save your mark. Try again." });
    }
  };

  const changeStatus = async (item: Item, status: Stage) => {
    if (status === item.status) return;
    if ((status === "REJECTED" || status === "HIRED") &&
      !window.confirm(`Mark ${item.candidate.name} as "${stageLabel(status)}"? The candidate will be notified by email.`)) return;
    onNotice(null);
    const res = await authFetch(`/api/v1/applications/${item.id}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) {
      onNotice({ kind: "error", text: data?.message || "Could not update the status" });
      return;
    }
    replaceItem({ ...item, status });
    onNotice({ kind: "ok", text: `${item.candidate.name} is now "${stageLabel(status)}". The candidate has been notified.` });
    void load(); // refresh stage counts
  };

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <>
      {/* Hiring stages with counts (Indeed pattern) */}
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
            <CandidateRow key={item.id} item={item} showJob={!jobId} onOpen={() => setSelected(item)} onMark={(v) => mark(item, v)} />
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

      {selected && (
        <CandidateDrawer
          item={selected}
          onClose={() => setSelected(null)}
          onStatus={(s) => changeStatus(selected, s)}
          onMark={(v) => mark(selected, v)}
          onError={(text) => onNotice({ kind: "error", text })}
        />
      )}
    </>
  );
}

function InterestButtons({ item, onMark }: { item: Item; onMark: (v: Interest) => void }) {
  return (
    <div role="group" aria-label={`Your mark for ${item.candidate.name}`} className="emp-interest">
      {INTERESTS.map(({ value, label, icon: Icon }) => (
        <button key={value} type="button" aria-pressed={item.interest === value} aria-label={`${label}: ${item.candidate.name}`} title={label} onClick={() => onMark(value)} className={`emp-interest-${value.toLowerCase()}`}>
          <Icon size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}

function CandidateRow({ item, showJob, onOpen, onMark }: { item: Item; showJob: boolean; onOpen: () => void; onMark: (v: Interest) => void }) {
  const c = item.candidate;
  return (
    <li className="emp-card emp-cand-row">
      <div className="emp-cand-main">
        <button type="button" className="emp-cand-name" onClick={onOpen}>{c.name}</button>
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
      </div>
      <div className="emp-cand-actions">
        <InterestButtons item={item} onMark={onMark} />
        <button type="button" className="tp-btn-secondary emp-view-btn" onClick={onOpen} aria-label={`View ${c.name}`}>View</button>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------
// Detail panel (side drawer)
// ---------------------------------------------------------------------------------------------

function CandidateDrawer({ item, onClose, onStatus, onMark, onError, readOnly = false }: {
  item: Item;
  onClose: () => void;
  onStatus?: (s: Stage) => void;
  onMark?: (v: Interest) => void;
  onError: (text: string) => void;
  readOnly?: boolean;
}) {
  const c = item.candidate;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const open = async (url: string) => { if (!(await openProtectedFile(url))) onError("This document could not be opened."); };

  return (
    <div className="emp-drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="cand-drawer-title" className="emp-drawer">
        <div className="emp-drawer-head">
          <div>
            <h2 id="cand-drawer-title">{c.name}</h2>
            <p className="emp-muted" style={{ margin: "0.2rem 0 0" }}>
              {[c.title, c.location, c.yearsOfExperience && `${c.yearsOfExperience} years of experience`].filter(Boolean).join(" · ") || "Profile not completed"}
            </p>
            {item.job && <p className="emp-muted" style={{ margin: "0.2rem 0 0" }}>Applied to <strong>{item.job.title}</strong> on {fmtDate(item.createdAt)}</p>}
          </div>
          <button type="button" className="emp-icon-btn" onClick={onClose} aria-label="Close candidate details" autoFocus><X size={16} aria-hidden /></button>
        </div>

        <div className="emp-drawer-contact">
          {c.email && <a href={`mailto:${c.email}`}><Mail size={14} aria-hidden /> {c.email}</a>}
          {c.phoneNumber && <a href={`tel:${c.phoneNumber}`}><Phone size={14} aria-hidden /> {c.phoneNumber}</a>}
          {c.linkedinUrl && <a href={c.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
          {c.portfolioUrl && <a href={c.portfolioUrl} target="_blank" rel="noopener noreferrer">Portfolio</a>}
        </div>

        {!readOnly && onStatus && onMark && (
          <div className="emp-drawer-controls">
            <label>
              <span className="emp-field-label">Application status</span>
              <select value={item.status} onChange={(e) => onStatus(e.target.value as Stage)} className="emp-input">
                {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <div>
              <span className="emp-field-label" aria-hidden="true">Your mark (private)</span>
              <InterestButtons item={item} onMark={onMark} />
            </div>
          </div>
        )}

        {item.match && (
          <section className="emp-drawer-section">
            <h3>Why this candidate</h3>
            <p>Fit score <strong>{item.match.score}/100</strong> (skills, title and experience overlap; no AI).</p>
            {item.match.matchedSkills.length > 0 && <p>Matching skills: {item.match.matchedSkills.join(", ")}</p>}
            <p>Applied to: {item.match.appliedTo.join(", ")}</p>
          </section>
        )}

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {item.resumeFileUrl ? <button type="button" className="tp-btn-secondary" onClick={() => void open(item.resumeFileUrl!)}>Open resume</button> : <span className="emp-muted">No resume uploaded</span>}
          {item.coverLetterFileUrl && <button type="button" className="tp-btn-secondary" onClick={() => void open(item.coverLetterFileUrl!)}>Open cover letter file</button>}
        </div>

        {typeof item.isUsCitizen === "boolean" && (
          <p className="emp-muted">U.S. citizen: <strong>{item.isUsCitizen ? "Yes" : "No"}</strong></p>
        )}

        {c.skills.length > 0 && (
          <section className="emp-drawer-section">
            <h3>Skills</h3>
            <ul className="emp-tag-list">{c.skills.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>
        )}
        {c.summary && (
          <section className="emp-drawer-section">
            <h3>Summary</h3>
            <p>{c.summary}</p>
          </section>
        )}
        <section className="emp-drawer-section">
          <h3>Cover letter</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{item.coverLetter || "No cover letter."}</p>
        </section>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Find candidates
// ---------------------------------------------------------------------------------------------

function FindCandidates({ jobId, jobTitle }: { jobId: string; jobTitle?: string }) {
  const [matches, setMatches] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Item | null>(null);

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
                <button type="button" className="emp-cand-name" onClick={() => setOpen(m)}>{m.candidate.name}</button>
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
                <button type="button" className="tp-btn-secondary emp-view-btn" onClick={() => setOpen(m)} aria-label={`View ${m.candidate.name}`}>View</button>
                {m.candidate.email && (
                  <a className="tp-btn-primary emp-view-btn" href={`mailto:${m.candidate.email}?subject=${encodeURIComponent(`Invitation to apply: ${jobTitle ?? "a new role"}`)}`}>Invite by email</a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && <CandidateDrawer item={open} readOnly onClose={() => setOpen(null)} onError={setError} />}
    </>
  );
}
