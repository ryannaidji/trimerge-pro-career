"use client";

// Candidates › AI ranking (Gerri request #2: "top 5-10 resumes with AI").
// For one job: the applicants ranked by an advisory AI match score (0-100) with a short summary,
// required skills met / missing, strengths and concerns, so the recruiter sees the best fits first
// without opening every resume. "Score applicants" queues the applicants without a current score;
// the list refreshes while the scoring runs in the background.
// Data: GET / POST /api/v1/applications/employer/ai-ranking. Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Sparkles } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { rememberList, stageLabel } from "./candidateShared";

type Ranked = {
  rank: number;
  applicationId: string;
  status: string;
  appliedAt: string;
  candidate: { name: string; title: string; location: string; yearsOfExperience: string };
  ai: {
    score: number; recommendation: string; confidenceLevel: string; summary: string;
    strengths: string[]; concerns: string[]; requiredSkillsMatched: string[]; requiredSkillsMissing: string[];
    isCurrent: boolean; model: string;
  };
};
type Ranking = {
  job: { id: string; title: string };
  ai: { enabled: boolean; model: string };
  running: boolean;
  counts: { total: number; scored: number; outdated: number; queued: number; failed: number; skipped: number; notScored: number };
  ranked: Ranked[];
  problems: { applicationId: string; name: string; status: string; reason: string }[];
};

const TOP_OPTIONS = [5, 10, 20, 50];

export const RECOMMENDATION_LABELS: Record<string, string> = {
  STRONG_MATCH: "Strong match",
  GOOD_MATCH: "Good match",
  PARTIAL_MATCH: "Partial match",
  LOW_MATCH: "Low match",
};

export const scoreClass = (score: number) => (score >= 85 ? "strong" : score >= 70 ? "good" : score >= 50 ? "partial" : "low");

export function AiScoreBadge({ score, label }: { score: number; label?: string }) {
  return (
    <span className={`emp-ai-score emp-ai-score--${scoreClass(score)}`} title="Advisory AI match score">
      <Sparkles size={13} aria-hidden /> {score}% {label ? <span className="emp-ai-score-label">{label}</span> : null}
    </span>
  );
}

export default function AiRanking({ jobId, jobTitle }: { jobId: string; jobTitle?: string }) {
  const [top, setTop] = useState(10);
  const [loaded, setData] = useState<Ranking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    if (!jobId) return;
    try {
      const res = await authFetch(`/api/v1/applications/employer/ai-ranking?jobId=${encodeURIComponent(jobId)}&limit=${top}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d?.message || "Could not load the AI ranking");
      setData(d);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the AI ranking");
    }
  }, [jobId, top]);

  // Loading data when the job or the top size changes is the purpose of this effect
  useEffect(() => { void load(); }, [load]);
  // Results of a previously selected job count as "still loading"
  const data = loaded && loaded.job.id === jobId ? loaded : null;

  // Refresh every 4 s while applicants are being scored
  useEffect(() => {
    if (!data?.running) return;
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [data?.running, load]);

  const start = async () => {
    setStarting(true);
    setNotice(null);
    const res = await authFetch("/api/v1/applications/employer/ai-ranking", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setStarting(false);
    if (!res || !res.ok) { setError(d?.message || "Could not start the AI scoring"); return; }
    setNotice(d.message);
    void load();
  };

  if (!jobId) {
    return (
      <div className="emp-card emp-empty">
        <h2>Choose a job</h2>
        <p>The AI reads each applicant&apos;s resume against the job description and lists the best matches first.</p>
      </div>
    );
  }

  const c = data?.counts;
  const toScore = c ? c.notScored + c.failed + c.skipped + c.outdated : 0;
  const open = () => rememberList({ ids: (data?.ranked ?? []).map((r) => r.applicationId), backHref: `/employer/candidates?jobId=${encodeURIComponent(jobId)}&tab=ai`, label: "Back to AI ranking" });

  return (
    <>
      <div className="emp-card emp-ai-head">
        <div>
          <h2>Top applicants{jobTitle ? ` for ${jobTitle}` : ""}</h2>
          <p className="emp-muted">
            Ranked by an AI reading each resume against the job description. Scores are advisory: they help you choose
            who to review first. You make every hiring decision.
          </p>
          {c && (
            <p className="emp-ai-progress" role="status">
              {c.scored} of {c.total} applicant{c.total === 1 ? "" : "s"} scored
              {c.queued > 0 && ` · ${c.queued} being scored…`}
              {c.outdated > 0 && ` · ${c.outdated} outdated (job or resume changed)`}
              {c.failed + c.skipped > 0 && ` · ${c.failed + c.skipped} could not be scored`}
            </p>
          )}
        </div>
        <div className="emp-ai-actions">
          <label className="emp-filter-field">
            <select aria-label="Number of applicants shown" value={top} onChange={(e) => setTop(Number(e.target.value))}>
              {TOP_OPTIONS.map((n) => <option key={n} value={n}>Top {n}</option>)}
            </select>
          </label>
          {data?.ai.enabled && (
            <button type="button" className="tp-btn-primary" onClick={() => void start()} disabled={starting || data.running || toScore === 0}>
              <Sparkles size={15} aria-hidden /> {data.running ? "Scoring…" : toScore > 0 ? `Score ${toScore} applicant${toScore === 1 ? "" : "s"}` : "All scored"}
            </button>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {notice && <p role="status" className="emp-notice">{notice}</p>}
        {error && <p role="alert" className="emp-error">{error}</p>}
      </div>

      {data && !data.ai.enabled && (
        <div className="emp-card emp-empty">
          <h2>AI ranking is turned off</h2>
          <p>An administrator can turn it on in the API settings (AI_MATCHING_ENABLED and LLM_PROVIDER). Existing scores still show below.</p>
        </div>
      )}

      {data === null && !error ? (
        <p className="emp-muted" role="status">Loading the AI ranking…</p>
      ) : data && data.ranked.length === 0 ? (
        <div className="emp-card emp-empty">
          <h2>No AI scores yet</h2>
          <p>{data.counts.total === 0 ? "Nobody has applied to this job yet." : data.ai.enabled ? "Click “Score applicants” to rank them." : "No applicant has been scored."}</p>
        </div>
      ) : (
        <ol className="emp-cand-list emp-ai-list">
          {(data?.ranked ?? []).map((r) => <RankedRow key={r.applicationId} r={r} onOpen={open} />)}
        </ol>
      )}

      {data && data.problems.length > 0 && (
        <details className="emp-card emp-ai-problems">
          <summary>{data.problems.length} applicant{data.problems.length === 1 ? "" : "s"} could not be scored</summary>
          <ul>
            {data.problems.map((p) => (
              <li key={p.applicationId}>
                <Link href={`/employer/candidates/${p.applicationId}`}>{p.name}</Link>
                <span className="emp-muted"> · {p.reason || (p.status === "SKIPPED" ? "Skipped" : "Failed")}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {data && <p className="emp-muted emp-ai-model">Model: {data.ai.model}</p>}
    </>
  );
}

function RankedRow({ r, onOpen }: { r: Ranked; onOpen: () => void }) {
  const href = `/employer/candidates/${r.applicationId}`;
  return (
    <li className="emp-card emp-ai-row">
      <div className="emp-ai-rank" aria-label={`Rank ${r.rank}`}>#{r.rank}</div>
      <div className="emp-ai-body">
        <div className="emp-ai-title">
          <Link href={href} className="emp-cand-name" onClick={onOpen}>{r.candidate.name}</Link>
          <AiScoreBadge score={r.ai.score} label={RECOMMENDATION_LABELS[r.ai.recommendation]} />
          {!r.ai.isCurrent && <span className="emp-stage-badge" title="The job or the resume changed after scoring">Outdated</span>}
        </div>
        <div className="emp-muted">
          {[r.candidate.title, r.candidate.yearsOfExperience && `${r.candidate.yearsOfExperience} years`].filter(Boolean).join(" · ")}
          {r.candidate.location && <> · <MapPin size={12} aria-hidden /> {r.candidate.location}</>}
          {" · "}{stageLabel(r.status)} · Confidence {r.ai.confidenceLevel.toLowerCase()}
        </div>
        {r.ai.summary && <p className="emp-ai-summary">{r.ai.summary}</p>}
        <AiSkills matched={r.ai.requiredSkillsMatched} missing={r.ai.requiredSkillsMissing} />
      </div>
      <div className="emp-cand-actions">
        <Link href={href} className="tp-btn-secondary emp-view-btn" onClick={onOpen} aria-label={`View ${r.candidate.name}`}>View</Link>
      </div>
    </li>
  );
}

export function AiSkills({ matched, missing }: { matched: string[]; missing: string[] }) {
  if (!matched.length && !missing.length) return null;
  return (
    <div className="emp-ai-skills">
      {matched.length > 0 && (
        <ul className="emp-tag-list emp-tag-list--ok" aria-label="Required skills met">
          {matched.slice(0, 8).map((s) => <li key={s}>✓ {s}</li>)}
        </ul>
      )}
      {missing.length > 0 && (
        <ul className="emp-tag-list emp-tag-list--missing" aria-label="Required skills missing">
          {missing.slice(0, 8).map((s) => <li key={s}>✗ {s}</li>)}
        </ul>
      )}
    </div>
  );
}
