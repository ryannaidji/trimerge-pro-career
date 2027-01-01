"use client";

// Candidate page: back link with "2 of 20" and previous / next, header with the
// candidate and the job, tabs (Resume shown in the page, Application, Profile) and a side column with
// the hiring stage, the private mark, contact details and the candidate's other applications.
// The side column also shows the advisory AI match (score, summary, skills) when the applicant was scored.
// Data: GET /api/v1/applications/employer/:id. Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import { formatPhone } from "@/app/util/phone";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Mail, MapPin, Phone } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { openProtectedFile } from "@/app/util/files";
import {
  InterestButtons, Item, ListContext, STAGES, Stage, fmtDate, readList, saveMark, stageLabel,
} from "../candidateShared";
import { AiScoreBadge, AiSkills, RECOMMENDATION_LABELS } from "../AiRanking";

type Other = { id: string; status: Stage; createdAt: string; job: { id: string; title: string; location: string } | null };
type Tab = "resume" | "application" | "profile";
type AiMatch = {
  score: number; recommendation: string; confidenceLevel: string; summary: string; strengths: string[]; concerns: string[];
  requiredSkillsMatched: string[]; requiredSkillsMissing: string[]; model: string; evaluatedAt: string;
};

export default function CandidateDetail({ id }: { id: string }) {
  const [item, setItem] = useState<Item | null>(null);
  const [others, setOthers] = useState<Other[]>([]);
  const [aiMatch, setAiMatch] = useState<AiMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("resume");
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // The list the recruiter came from (set by the Candidates page); read once after mounting
  const [list, setList] = useState<ListContext | null>(null);
  useEffect(() => { setList(readList()); }, []);

  useEffect(() => {
    let alive = true;
    authFetch(`/api/v1/applications/employer/${encodeURIComponent(id)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(r.status === 404 ? "This application does not exist or is not one of your jobs." : d?.message || "Could not load the candidate");
        if (alive) { setItem(d.application); setOthers(d.otherApplications ?? []); setAiMatch(d.aiMatch ?? null); setError(null); }
      })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : "Could not load the candidate"); });
    return () => { alive = false; };
  }, [id]);

  const position = list ? list.ids.indexOf(id) : -1;
  const prevId = position > 0 ? list!.ids[position - 1] : null;
  const nextId = position >= 0 && position < (list?.ids.length ?? 0) - 1 ? list!.ids[position + 1] : null;
  const backHref = list?.backHref ?? "/employer/candidates";

  const changeStatus = async (status: Stage) => {
    if (!item || status === item.status) return;
    if ((status === "REJECTED" || status === "HIRED") &&
      !window.confirm(`Mark ${item.candidate.name} as "${stageLabel(status)}"? The candidate will be notified by email.`)) return;
    setSaving(true);
    setNotice(null);
    const res = await authFetch(`/api/v1/applications/${item.id}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setSaving(false);
    if (!res || !res.ok) {
      setNotice({ kind: "error", text: data?.message || "Could not update the status" });
      return;
    }
    setItem({ ...item, status });
    setNotice({ kind: "ok", text: `${item.candidate.name} is now "${stageLabel(status)}". The candidate has been notified.` });
  };

  const mark = async (value: "YES" | "MAYBE" | "NO") => {
    if (!item) return;
    const next = await saveMark(item, value);
    if (next === undefined) setNotice({ kind: "error", text: "Could not save your mark. Try again." });
    else setItem({ ...item, interest: next });
  };

  if (error) {
    return (
      <div className="emp-card emp-empty">
        <h1 style={{ fontSize: "1.35rem" }}>{error}</h1>
        <Link href={backHref} className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Back to candidates</Link>
      </div>
    );
  }
  if (!item) return <p className="emp-muted" role="status">Loading candidate…</p>;

  const c = item.candidate;
  const tabs: { id: Tab; label: string }[] = [
    { id: "resume", label: "Resume" },
    { id: "application", label: "Application" },
    { id: "profile", label: "Profile" },
  ];

  return (
    <div className="cd-page">
      {/* Back, position in the list, previous / next */}
      <nav className="cd-nav" aria-label="Candidate navigation">
        <Link href={backHref} className="cd-back"><ArrowLeft size={16} aria-hidden /> {list?.label ?? "Back to candidates"}</Link>
        {position >= 0 && (
          <div className="cd-pager">
            <span>{position + 1} of {list!.ids.length}</span>
            {prevId ? <Link href={`/employer/candidates/${prevId}`} className="emp-icon-btn" aria-label="Previous candidate"><ChevronLeft size={16} aria-hidden /></Link>
              : <span className="emp-icon-btn cd-disabled" aria-hidden="true"><ChevronLeft size={16} /></span>}
            {nextId ? <Link href={`/employer/candidates/${nextId}`} className="emp-icon-btn" aria-label="Next candidate"><ChevronRight size={16} aria-hidden /></Link>
              : <span className="emp-icon-btn cd-disabled" aria-hidden="true"><ChevronRight size={16} /></span>}
          </div>
        )}
      </nav>

      <header className="emp-card cd-header">
        <div>
          <h1>{c.name}</h1>
          <p className="emp-muted cd-sub">
            {[c.title, c.yearsOfExperience && `${c.yearsOfExperience} years of experience`].filter(Boolean).join(" · ") || "Profile not completed"}
          </p>
          {c.location && <p className="emp-muted cd-sub"><MapPin size={13} aria-hidden /> {c.location}</p>}
          {item.job && (
            <p className="cd-applied">
              Applied to <Link href={`/employer/candidates?jobId=${encodeURIComponent(item.job.id)}`}>{item.job.title}</Link>
              {item.job.location ? ` (${item.job.location})` : ""} on {fmtDate(item.createdAt)}
            </p>
          )}
        </div>
        <div className="cd-contact">
          {c.email && <a href={`mailto:${c.email}`} className="tp-btn-secondary"><Mail size={15} aria-hidden /> Email</a>}
          {c.phoneNumber && <a href={`tel:${c.phoneNumber}`} className="tp-btn-secondary"><Phone size={15} aria-hidden /> Call</a>}
        </div>
      </header>

      <div aria-live="polite">
        {notice && <p role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "error" ? "emp-error" : "emp-notice"}>{notice.text}</p>}
      </div>

      <div className="cd-layout">
        <section className="emp-card cd-main">
          <div role="tablist" aria-label="Candidate details" className="emp-stage-tabs cd-tabs">
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" id={`cd-tab-${t.id}`} aria-controls={`cd-panel-${t.id}`} aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`cd-panel-${tab}`} aria-labelledby={`cd-tab-${tab}`} className="cd-panel">
            {tab === "resume" && <ResumeViewer url={item.resumeFileUrl} name={c.name} />}

            {tab === "application" && (
              <div className="cd-sections">
                <section>
                  <h2>Cover letter</h2>
                  <p style={{ whiteSpace: "pre-wrap" }}>{item.coverLetter || "No cover letter."}</p>
                  {item.coverLetterFileUrl && (
                    <button type="button" className="tp-btn-secondary" onClick={() => void openProtectedFile(item.coverLetterFileUrl!)}>
                      <Download size={15} aria-hidden /> Download cover letter file
                    </button>
                  )}
                </section>
                {typeof item.isUsCitizen === "boolean" && (
                  <section>
                    <h2>Questions</h2>
                    <p>Are you a U.S. citizen? <strong>{item.isUsCitizen ? "Yes" : "No"}</strong></p>
                  </section>
                )}
              </div>
            )}

            {tab === "profile" && (
              <div className="cd-sections">
                <section>
                  <h2>Summary</h2>
                  <p>{c.summary || "No summary yet."}</p>
                </section>
                <section>
                  <h2>Skills</h2>
                  {c.skills.length ? <ul className="emp-tag-list">{c.skills.map((s) => <li key={s}>{s}</li>)}</ul> : <p>No skills listed.</p>}
                </section>
                {(c.linkedinUrl || c.portfolioUrl) && (
                  <section>
                    <h2>Links</h2>
                    <p style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                      {c.linkedinUrl && <a href={c.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
                      {c.portfolioUrl && <a href={c.portfolioUrl} target="_blank" rel="noopener noreferrer">Portfolio</a>}
                    </p>
                  </section>
                )}
              </div>
            )}
          </div>
        </section>

        <aside className="cd-side" aria-label="Hiring">
          <div className="emp-card cd-box">
            <label>
              <span className="emp-field-label">Hiring stage</span>
              <select aria-label="Application status" value={item.status} disabled={saving} onChange={(e) => void changeStatus(e.target.value as Stage)} className="emp-input">
                {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <p className="emp-muted" style={{ margin: 0 }}>The candidate gets an email when the stage changes.</p>
            <div>
              <span className="emp-field-label" aria-hidden="true">Your mark (private)</span>
              <InterestButtons item={item} onMark={(v) => void mark(v)} />
            </div>
          </div>

          {aiMatch && (
            <div className="emp-card cd-box" aria-label="AI match">
              <h2>AI match</h2>
              <div><AiScoreBadge score={aiMatch.score} label={RECOMMENDATION_LABELS[aiMatch.recommendation]} /></div>
              {aiMatch.summary && <p style={{ margin: 0 }}>{aiMatch.summary}</p>}
              <AiSkills matched={aiMatch.requiredSkillsMatched} missing={aiMatch.requiredSkillsMissing} />
              {aiMatch.strengths.length > 0 && (
                <div><span className="emp-field-label">Strengths</span><ul className="cd-ai-list">{aiMatch.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
              )}
              {aiMatch.concerns.length > 0 && (
                <div><span className="emp-field-label">To check</span><ul className="cd-ai-list">{aiMatch.concerns.map((s) => <li key={s}>{s}</li>)}</ul></div>
              )}
              <p className="emp-muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                Advisory only · confidence {aiMatch.confidenceLevel.toLowerCase()} · {aiMatch.model} · {fmtDate(aiMatch.evaluatedAt)}
              </p>
            </div>
          )}

          <div className="emp-card cd-box">
            <h2>Contact</h2>
            {c.email && <a href={`mailto:${c.email}`} className="cd-line"><Mail size={14} aria-hidden /> {c.email}</a>}
            {c.phoneNumber && <a href={`tel:${c.phoneNumber}`} className="cd-line"><Phone size={14} aria-hidden /> {formatPhone(c.phoneNumber)}</a>}
          </div>

          {others.length > 0 && (
            <div className="emp-card cd-box">
              <h2>Other applications</h2>
              <ul className="cd-others">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link href={`/employer/candidates/${o.id}`}>{o.job?.title ?? "A job"}</Link>
                    <span className="emp-muted"> · {stageLabel(o.status)} · {fmtDate(o.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// Private resume shown inside the page: fetched with the recruiter's token, PDFs in a frame,
// other formats (DOC, DOCX) offered as a download
function ResumeViewer({ url, name }: { url?: string; name: string }) {
  const [state, setState] = useState<{ src?: string; type?: string; error?: string } | null>(null);

  const load = useCallback(async () => {
    if (!url) return;
    if (!url.includes("/api/v1/files/")) { setState({ src: url, type: url.toLowerCase().endsWith(".pdf") ? "application/pdf" : "" }); return; }
    const res = await authFetch(url).catch(() => null);
    if (!res || !res.ok) { setState({ error: "The resume could not be loaded." }); return; }
    const blob = await res.blob();
    setState({ src: URL.createObjectURL(blob), type: blob.type });
  }, [url]);

  useEffect(() => { void load(); }, [load]);
  // Free the temporary URL when leaving the page or switching candidates
  useEffect(() => () => { if (state?.src?.startsWith("blob:")) URL.revokeObjectURL(state.src); }, [state?.src]);

  if (!url) return <p className="emp-muted">No resume uploaded.</p>;
  if (!state) return <p className="emp-muted" role="status">Loading resume…</p>;
  if (state.error) return <p role="alert" className="emp-error">{state.error}</p>;

  return (
    <div style={{ display: "grid", gap: "0.75rem" }}>
      <div>
        <button type="button" className="tp-btn-secondary" onClick={() => void openProtectedFile(url)}><Download size={15} aria-hidden /> Download resume</button>
      </div>
      {state.type === "application/pdf" ? (
        <iframe src={state.src} title={`Resume of ${name}`} className="cd-resume" />
      ) : (
        <p className="emp-muted">This resume is a Word document: download it to read it.</p>
      )}
    </div>
  );
}
