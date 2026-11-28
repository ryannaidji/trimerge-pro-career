"use client";

// Employer portal jobs table (phase 2, inspired by Indeed "Jobs"): filters, candidate counts,
// status per job, drafts with "Finish posting", tags and actions.
// Data: GET /api/v1/jobs/employer/my-jobs (filters + counts in one request).
// Author: Ryan Naidji
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MoreHorizontal, Pencil, Search, Tag, X } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { departmentLabel } from "@/app/util/departments";

export type TableJob = {
  id: string;
  _id?: string;
  title?: string;
  location?: string;
  department?: string;
  status?: "OPEN" | "CLOSED" | "DRAFT" | string;
  createdAt?: string;
  tags?: string[];
  candidates?: { total: number; new: number };
  [key: string]: unknown;
};

const STATUSES = [
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
  { value: "DRAFT", label: "Draft" },
] as const;
const PAGE_SIZE = 20;

function relativeDate(iso?: string) {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  const years = Math.floor(days / 365);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";

export default function EmployerJobsTable({ refreshKey, onEdit, onChanged }: {
  refreshKey: number;
  onEdit: (job: TableJob) => void;
  onChanged: () => void;
}) {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [location, setLocation] = useState("");
  const [statuses, setStatuses] = useState<string[]>(["OPEN", "CLOSED", "DRAFT"]);
  const [tag, setTag] = useState(searchParams.get("tag") ?? "");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [jobs, setJobs] = useState<TableJob[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tagJob, setTagJob] = useState<TableJob | null>(null);
  const [deleteJob, setDeleteJob] = useState<TableJob | null>(null);

  // Wait until typing stops before searching
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), sort });
    if (statuses.length && statuses.length < STATUSES.length) qs.set("status", statuses.join(","));
    if (debounced) qs.set("search", debounced);
    if (location.trim()) qs.set("location", location.trim());
    if (tag) qs.set("tag", tag);
    try {
      const res = await authFetch(`/api/v1/jobs/employer/my-jobs?${qs}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not load your jobs");
      setJobs((data.jobs as TableJob[]).map((j) => ({ ...j, id: String(j.id ?? j._id) })));
      setTotal(data.pagination?.total ?? 0);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your jobs");
      setJobs([]);
    }
  }, [page, sort, statuses, debounced, location, tag]);

  const loadTags = useCallback(async () => {
    const res = await authFetch("/api/v1/jobs/employer/tags").catch(() => null);
    const data = res && res.ok ? await res.json() : { tags: [] };
    setAllTags((data.tags as { name: string }[]).map((t) => t.name));
  }, []);

  // Data loading on filter changes is the effect's purpose; state is set after the request resolves
  useEffect(() => { void load(); }, [load, refreshKey]);
  useEffect(() => { void loadTags(); }, [loadTags, refreshKey]);

  const resetPage = () => setPage(1);
  const toggleStatus = (value: string) => {
    resetPage();
    setStatuses((cur) => (cur.includes(value) ? cur.filter((s) => s !== value) : [...cur, value]));
  };

  const updateJob = async (job: TableJob, body: Record<string, unknown>, done: string) => {
    setBusyId(job.id);
    setMessage(null);
    try {
      const res = await authFetch(`/api/v1/jobs/${encodeURIComponent(job.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not update the job");
      setMessage(done);
      await Promise.all([load(), loadTags()]);
      onChanged();
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not update the job");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const removeJob = async (job: TableJob) => {
    setBusyId(job.id);
    try {
      const res = await authFetch(`/api/v1/jobs/${encodeURIComponent(job.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete the job");
      setMessage(`"${job.title}" was deleted.`);
      setDeleteJob(null);
      await load();
      onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not delete the job");
    } finally {
      setBusyId(null);
    }
  };

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const filtersOn = !!debounced || !!location.trim() || !!tag || statuses.length < STATUSES.length;

  return (
    <section aria-labelledby="jobs-table-heading">
      <h2 id="jobs-table-heading" className="sr-only">Your jobs</h2>

      {/* Filters (Indeed pattern: pills + search + sort + result count) */}
      <div className="emp-filters">
        <label className="emp-search">
          <Search size={16} aria-hidden />
          <input aria-label="Search by job title" value={search} onChange={(e) => { setSearch(e.target.value); resetPage(); }} placeholder="Search by job title" />
        </label>
        <div role="group" aria-label="Job status" className="emp-pills">
          {STATUSES.map((s) => (
            <button key={s.value} type="button" aria-pressed={statuses.includes(s.value)} onClick={() => toggleStatus(s.value)} className="emp-pill">
              {s.label}
            </button>
          ))}
        </div>
        <label className="emp-filter-field">
          <input aria-label="Filter by location" value={location} onChange={(e) => { setLocation(e.target.value); resetPage(); }} placeholder="Location" />
        </label>
        <label className="emp-filter-field">
          <select aria-label="Filter by tag" value={tag} onChange={(e) => { setTag(e.target.value); resetPage(); }}>
            <option value="">All tags</option>
            {tag && !allTags.some((t) => t.toLowerCase() === tag.toLowerCase()) && <option value={tag}>{tag}</option>}
            {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="emp-filter-field">
          <select aria-label="Sort jobs" value={sort} onChange={(e) => { setSort(e.target.value); resetPage(); }}>
            <option value="newest">Sort by: Newest</option>
            <option value="oldest">Sort by: Oldest</option>
            <option value="title">Sort by: Title</option>
          </select>
        </label>
        <span role="status" className="emp-result-count">
          {jobs === null ? "Loading…" : `${total} result${total === 1 ? "" : "s"}`}
        </span>
        {filtersOn && (
          <button type="button" className="emp-link-btn" onClick={() => { setSearch(""); setLocation(""); setTag(""); setStatuses(STATUSES.map((s) => s.value)); resetPage(); }}>
            Clear filters
          </button>
        )}
      </div>

      {message && <p role="status" className="emp-notice">{message}</p>}
      {error && <p role="alert" className="emp-error">{error}</p>}

      {jobs !== null && jobs.length === 0 && !error ? (
        <div className="emp-card emp-empty">
          <h2>{filtersOn ? "No jobs match these filters" : "No jobs yet"}</h2>
          <p>{filtersOn ? "Try removing a filter." : "Post your first job to start receiving applications."}</p>
          {!filtersOn && <Link href="/employer/jobs/new" className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Post a job</Link>}
        </div>
      ) : (
        <div className="emp-card emp-table-wrap">
          <table className="emp-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Job title</th>
                <th scope="col" role="columnheader">Candidates</th>
                <th scope="col" role="columnheader">Date posted</th>
                <th scope="col" role="columnheader">Job status</th>
                <th scope="col" role="columnheader"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {(jobs ?? []).map((job) => {
                const title = job.title || "Untitled job";
                const candidatesHref = `/employer/candidates?jobId=${encodeURIComponent(job.id)}`;
                return (
                  <tr role="row" key={job.id}>
                    <td role="cell" data-label="Job title">
                      {job.status === "DRAFT" ? (
                        <span className="emp-job-title">{title}</span>
                      ) : (
                        <Link href={candidatesHref} className="emp-job-title">{title}</Link>
                      )}
                      <div className="emp-muted">{[departmentLabel(job.department), job.location].filter(Boolean).join(" · ") || "Remote"}</div>
                      {job.tags && job.tags.length > 0 && (
                        <ul className="emp-tag-list" aria-label="Tags">
                          {job.tags.map((t) => <li key={t}><Tag size={11} aria-hidden /> {t}</li>)}
                        </ul>
                      )}
                    </td>
                    <td role="cell" data-label="Candidates">
                      {job.status === "DRAFT" ? (
                        <span className="emp-draft-note">Your job post is incomplete.</span>
                      ) : (
                        <div className="emp-counts">
                          <Link href={candidatesHref}><strong>{job.candidates?.total ?? 0}</strong> All</Link>
                          <Link href={candidatesHref}><strong>{job.candidates?.new ?? 0}</strong> New</Link>
                          <Link href={`/employer/candidates?jobId=${encodeURIComponent(job.id)}&tab=find`}><strong aria-hidden="true">›</strong> Matches</Link>
                        </div>
                      )}
                    </td>
                    <td role="cell" data-label="Date posted">
                      <div>{relativeDate(job.createdAt)}</div>
                      <div className="emp-muted">{fmtDate(job.createdAt)}</div>
                    </td>
                    <td role="cell" data-label="Job status">
                      {job.status === "DRAFT" ? (
                        <button type="button" className="tp-btn-primary emp-finish-btn" onClick={() => onEdit(job)}>Finish posting</button>
                      ) : (
                        <select
                          aria-label={`Status for ${title}`}
                          className={`emp-status emp-status--${String(job.status).toLowerCase()}`}
                          value={job.status}
                          disabled={busyId === job.id}
                          onChange={(e) => updateJob(job, { status: e.target.value }, `"${title}" is now ${e.target.value === "OPEN" ? "open" : "closed"}.`)}
                        >
                          <option value="OPEN">Open</option>
                          <option value="CLOSED">Closed</option>
                        </select>
                      )}
                    </td>
                    <td role="cell" data-label="Actions" className="emp-actions-cell">
                      <button type="button" className="emp-icon-btn" title="Edit job" aria-label={`Edit ${title}`} onClick={() => onEdit(job)}>
                        <Pencil size={15} aria-hidden />
                      </button>
                      <RowMenu
                        title={title}
                        onTags={() => setTagJob(job)}
                        onDelete={() => setDeleteJob(job)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Jobs pages" className="emp-pager">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>← Previous</button>
          <span>Showing {from}–{to} of {total}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={to >= total}>Next →</button>
        </nav>
      )}

      {tagJob && (
        <TagsDialog
          job={tagJob}
          suggestions={allTags}
          saving={busyId === tagJob.id}
          onClose={() => setTagJob(null)}
          onSave={async (tags) => { if (await updateJob(tagJob, { tags }, `Tags saved for "${tagJob.title}".`)) setTagJob(null); }}
        />
      )}

      {deleteJob && (
        <ConfirmDialog
          title={`Delete "${deleteJob.title}"?`}
          text="The job post and its applications can no longer be managed. This cannot be undone."
          confirm="Delete job"
          busy={busyId === deleteJob.id}
          onCancel={() => setDeleteJob(null)}
          onConfirm={() => removeJob(deleteJob)}
        />
      )}
    </section>
  );
}

// "⋯" actions menu: keyboard accessible (Escape closes and returns focus)
function RowMenu({ title, onTags, onDelete }: { title: string; onTags: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button ref={btn} type="button" className="emp-icon-btn" aria-label={`More actions for ${title}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open && (
        <ul id={id} className="emp-menu">
          <li><button type="button" onClick={() => { setOpen(false); onTags(); }}>Manage tags</button></li>
          <li><button type="button" className="emp-danger" onClick={() => { setOpen(false); onDelete(); }}>Delete job</button></li>
        </ul>
      )}
    </div>
  );
}

function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="emp-dialog-backdrop">
      <div role="dialog" aria-modal="true" aria-label={label} className="emp-dialog">{children}</div>
    </div>
  );
}

function ConfirmDialog({ title, text, confirm, busy, onCancel, onConfirm }: {
  title: string; text: string; confirm: string; busy: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <Dialog label={title} onClose={onCancel}>
      <h2>{title}</h2>
      <p className="emp-muted">{text}</p>
      <div className="emp-dialog-actions">
        <button type="button" className="tp-btn-secondary" onClick={onCancel} autoFocus>Cancel</button>
        <button type="button" className="emp-danger-btn" onClick={onConfirm} disabled={busy}>{busy ? "Deleting…" : confirm}</button>
      </div>
    </Dialog>
  );
}

function TagsDialog({ job, suggestions, saving, onClose, onSave }: {
  job: TableJob; suggestions: string[]; saving: boolean; onClose: () => void; onSave: (tags: string[]) => void;
}) {
  const [tags, setTags] = useState<string[]>(job.tags ?? []);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const listId = useId();
  const add = () => {
    const t = draft.trim().replace(/\s+/g, " ");
    if (!t) return;
    if (t.length > 40) { setErr("A tag can have up to 40 characters."); return; }
    if (tags.length >= 20) { setErr("A job can have up to 20 tags."); return; }
    if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) setTags([...tags, t]);
    setDraft("");
    setErr(null);
  };
  return (
    <Dialog label={`Tags for ${job.title}`} onClose={onClose}>
      <h2>Manage tags</h2>
      <p className="emp-muted">Tags are private labels to group your jobs. Candidates never see them.</p>
      <p style={{ fontWeight: 700, margin: "0.5rem 0" }}>{job.title}</p>
      {tags.length > 0 ? (
        <ul className="emp-tag-list emp-tag-list--edit">
          {tags.map((t) => (
            <li key={t}>{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}><X size={12} aria-hidden /></button></li>
          ))}
        </ul>
      ) : <p className="emp-muted">No tags yet.</p>}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
        <label style={{ flex: 1 }}>
          <span className="sr-only">New tag</span>
          <input list={listId} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a tag, e.g. Federal" maxLength={40} className="emp-input" />
        </label>
        <datalist id={listId}>{suggestions.filter((s) => !tags.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
        <button type="submit" className="tp-btn-secondary">Add</button>
      </form>
      {err && <p role="alert" className="emp-error">{err}</p>}
      <div className="emp-dialog-actions">
        <button type="button" className="tp-btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="tp-btn-primary" disabled={saving} onClick={() => onSave(tags)}>{saving ? "Saving…" : "Save tags"}</button>
      </div>
    </Dialog>
  );
}
