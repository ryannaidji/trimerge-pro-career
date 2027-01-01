"use client";

// Job details for Browse jobs (docs/browse-jobs-layout.md): shown in the right-hand panel on
// wide screens and full screen on phones. Plain sections, no boxes: header with Apply / Save,
// job details, the full description, then benefits.
// Author: Ryan Naidji
import React, { forwardRef } from "react";
import { ArrowLeft } from "lucide-react";
import { useUser } from "@/contexts/userContext/userContext";
import { departmentLabel } from "@/app/util/departments";
import {
  EXPERIENCE_LEVEL_OPTIONS, JOB_TYPE_OPTIONS, LOCATION_TYPE_OPTIONS, formatPay, labelOf,
} from "@/app/util/jobPostOptions";
import SaveJobButton from "./SaveJobButton";

export type JobDetail = {
  _id?: string;
  id?: string;
  title?: string;
  department?: string;
  location?: string;
  description?: string;
  requirements?: string;
  employmentType?: string;
  experienceLevel?: string | null;
  locationType?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  payDisplay?: string | null;
  payRate?: string | null;
  skills?: string[];
  benefits?: string[];
  usCitizenRequired?: boolean;
  numberOfHires?: number | null;
  applicationSettings?: { method?: string; email?: string; resume?: string; accommodationsContact?: string; fairChance?: boolean; backgroundCheck?: boolean };
  createdAt?: string;
};

/** "$60,000 - $80,000 per year", or "" when the job has no pay. */
export function jobPay(job: JobDetail): string {
  const min = job.salaryMin != null && job.salaryMin > 0 ? String(job.salaryMin) : "";
  const max = job.salaryMax != null && job.salaryMax > 0 ? String(job.salaryMax) : "";
  if (!min && !max) return "";
  const display = job.payDisplay || (min && max ? "RANGE" : min ? "STARTING" : "MAXIMUM");
  return formatPay(display, min, max, job.payRate || "YEAR");
}

/** "Today", "1 day ago", "12 days ago", "30+ days ago". */
export function postedAgo(iso?: string): string {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Posted today";
  if (days >= 30) return "Posted 30+ days ago";
  return `Posted ${days} day${days === 1 ? "" : "s"} ago`;
}

const isHtml = (text: string) => /<[a-z][\s\S]*>/i.test(text);
function Rich({ content }: { content: string }) {
  return isHtml(content)
    ? <div className="rte-display jd-text" dangerouslySetInnerHTML={{ __html: content }} />
    : <p className="jd-text" style={{ whiteSpace: "pre-line" }}>{content}</p>;
}

// The job-post wizard stores sections with markers, e.g. "[KEY RESPONSIBILITIES]"
function section(text: string, marker: string): string {
  const i = text.indexOf(marker);
  if (i === -1) return "";
  const start = i + marker.length;
  const next = text.indexOf("[", start);
  return (next === -1 ? text.slice(start) : text.slice(start, next)).trim();
}

type Props = { job: JobDetail; applied: boolean; onApply: () => void; onBack?: () => void };

export const JobDetails = forwardRef<HTMLHeadingElement, Props>(function JobDetails({ job, applied, onApply, onBack }, headingRef) {
  const { state } = useUser();
  const canApply = state.user?.accountType !== "EMPLOYER" && state.user?.accountType !== "ADMIN";
  const settings = job.applicationSettings ?? {};
  const pay = jobPay(job);
  const desc = job.description ?? "";
  const req = job.requirements ?? "";
  const structured = desc.includes("[KEY RESPONSIBILITIES]") || req.includes("[MINIMUM QUALIFICATIONS]");
  const parts: [string, string][] = structured
    ? [
        ["", desc.includes("[KEY RESPONSIBILITIES]") ? desc.slice(0, desc.indexOf("[KEY RESPONSIBILITIES]")).trim() : desc],
        ["Responsibilities", section(desc, "[KEY RESPONSIBILITIES]")],
        ["Qualifications", section(req, "[MINIMUM QUALIFICATIONS]")],
        ["Preferred qualifications", section(req, "[PREFERRED QUALIFICATIONS]")],
      ]
    : [["", desc], ["Requirements", req]];

  const facts: [string, string][] = [
    ["Pay", pay],
    ["Job type", labelOf(JOB_TYPE_OPTIONS, job.employmentType)],
    ["Experience", labelOf(EXPERIENCE_LEVEL_OPTIONS, job.experienceLevel ?? undefined)],
    ["Work location", labelOf(LOCATION_TYPE_OPTIONS, job.locationType)],
    ["Sector", departmentLabel(job.department)],
    ["Openings", job.numberOfHires && job.numberOfHires > 1 ? String(job.numberOfHires) : ""],
  ].filter(([, v]) => v && v !== "—") as [string, string][];
  const benefits = (job.benefits ?? []).filter((b) => b !== "Benefits Vary by Position");

  return (
    <article className="jd">
      <header className="jd-head">
        {onBack && (
          <button type="button" className="jd-back" onClick={onBack}>
            <ArrowLeft size={18} aria-hidden="true" /> Back to jobs
          </button>
        )}
        <h2 ref={headingRef} tabIndex={-1} className="jd-title">{job.title}</h2>
        <p className="jd-sub">{[job.location, job.employmentType && labelOf(JOB_TYPE_OPTIONS, job.employmentType)].filter(Boolean).join(" · ")}</p>
        {pay && <p className="jd-pay">{pay}</p>}
        {canApply && (
          <div className="jd-actions">
            {applied ? (
              <span className="jd-applied">Applied</span>
            ) : settings.method === "EMAIL" && settings.email ? (
              <a className="tp-btn-primary" href={`mailto:${settings.email}?subject=${encodeURIComponent(`Application: ${job.title ?? ""}`)}`}>Apply by email</a>
            ) : (
              // Applying needs a candidate account (#19): visitors sign in first
              <button type="button" className="tp-btn-primary" onClick={() => (state.user ? onApply() : window.location.assign("/login"))}>
                {state.user ? "Apply now" : "Log in to apply"}
              </button>
            )}
            <SaveJobButton jobId={job._id ?? job.id} />
          </div>
        )}
      </header>

      <div className="jd-body">
        <section aria-labelledby="jd-facts">
          <h3 id="jd-facts">Job details</h3>
          <dl className="jd-facts">
            {facts.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="jd-desc">
          <h3 id="jd-desc">Full job description</h3>
          {parts.filter(([, text]) => text).map(([title, text]) => (
            <div key={title || "summary"} className="jd-part">
              {title && <h4>{title}</h4>}
              <Rich content={text} />
            </div>
          ))}
        </section>

        {benefits.length > 0 && (
          <section aria-labelledby="jd-benefits">
            <h3 id="jd-benefits">Benefits</h3>
            <ul className="jd-chips">{benefits.map((b) => <li key={b}>{b}</li>)}</ul>
          </section>
        )}

        {settings.accommodationsContact && <p className="jd-muted">Accommodation requests: {settings.accommodationsContact}</p>}
        {job.createdAt && <p className="jd-muted">{postedAgo(job.createdAt)}</p>}
      </div>
    </article>
  );
});
