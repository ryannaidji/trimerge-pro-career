"use client";

// Employer portal "Tags" (phase 2, Indeed Jobs › Tags): tags used on the employer's jobs,
// how many jobs carry each, rename and delete. Tags are created from the jobs table ("Manage tags").
// Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { EmployerPageHeader } from "../../EmployerShell";

type TagRow = { name: string; jobs: number; lastUsed?: string };

export default function TagsClient() {
  const [tags, setTags] = useState<TagRow[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch("/api/v1/jobs/employer/tags").catch(() => null);
    const data = res && res.ok ? await res.json() : { tags: [] };
    setTags(data.tags);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async (path: string, init: RequestInit, done: string) => {
    setBusy(true);
    try {
      const res = await authFetch(path, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Something went wrong");
      setMessage(done);
      setEditing(null);
      setConfirmDelete(null);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const rename = (from: string) => {
    const to = draft.trim().replace(/\s+/g, " ");
    if (!to || to === from) { setEditing(null); return; }
    void send(`/api/v1/jobs/employer/tags/${encodeURIComponent(from)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: to }),
    }, `Tag "${from}" renamed to "${to}".`);
  };

  return (
    <>
      <EmployerPageHeader
        title="Jobs"
        tabs={[{ href: "/employer/jobs", label: "All jobs" }, { href: "/employer/jobs/tags", label: "Tags" }]}
        action={<Link href="/employer/jobs/new" className="tp-btn-primary">Post a job</Link>}
      />
      <div className="emp-card" style={{ padding: "1.25rem 1.5rem", marginBottom: "1rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Manage your tags</h2>
        <p className="emp-muted" style={{ margin: "0.35rem 0 0" }}>
          Tags are private labels to group your jobs (for example by contract or client). Add them from a job&apos;s
          <strong> ⋯ › Manage tags</strong> menu. Candidates never see them.
        </p>
      </div>
      {message && <p role="status" className="emp-notice">{message}</p>}
      {tags === null ? (
        <p className="emp-muted">Loading tags…</p>
      ) : tags.length === 0 ? (
        <div className="emp-card emp-empty">
          <h2>No tags yet</h2>
          <p>Open a job&apos;s ⋯ menu in All jobs and choose Manage tags.</p>
          <Link href="/employer/jobs" className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Go to all jobs</Link>
        </div>
      ) : (
        <div className="emp-card emp-table-wrap">
          <table className="emp-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Tag name</th>
                <th scope="col" role="columnheader">Jobs</th>
                <th scope="col" role="columnheader">Last used</th>
                <th scope="col" role="columnheader"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {tags.map((t) => (
                <tr role="row" key={t.name}>
                  <td role="cell" data-label="Tag name">
                    {editing === t.name ? (
                      <form onSubmit={(e) => { e.preventDefault(); rename(t.name); }} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                        <label><span className="sr-only">New name for {t.name}</span>
                          <input autoFocus className="emp-input" value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} />
                        </label>
                        <button type="submit" className="tp-btn-primary" disabled={busy}>Save</button>
                        <button type="button" className="tp-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
                      </form>
                    ) : t.name}
                  </td>
                  <td role="cell" data-label="Jobs"><Link href={`/employer/jobs?tag=${encodeURIComponent(t.name)}`}>{t.jobs} job{t.jobs === 1 ? "" : "s"}</Link></td>
                  <td role="cell" data-label="Last used">{t.lastUsed ? new Date(t.lastUsed).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "–"}</td>
                  <td role="cell" data-label="Actions" className="emp-actions-cell">
                    {confirmDelete === t.name ? (
                      <>
                        <span style={{ fontWeight: 700, color: "#991b1b" }}>Remove from {t.jobs} job{t.jobs === 1 ? "" : "s"}?</span>
                        <button type="button" className="tp-btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
                        <button type="button" className="emp-danger-btn" disabled={busy} onClick={() => send(`/api/v1/jobs/employer/tags/${encodeURIComponent(t.name)}`, { method: "DELETE" }, `Tag "${t.name}" deleted.`)}>Delete</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="emp-icon-btn" aria-label={`Rename tag ${t.name}`} title="Rename" onClick={() => { setEditing(t.name); setDraft(t.name); }}><Pencil size={15} aria-hidden /></button>
                        <button type="button" className="emp-icon-btn emp-danger" aria-label={`Delete tag ${t.name}`} title="Delete" onClick={() => setConfirmDelete(t.name)}><Trash2 size={15} aria-hidden /></button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
