"use client";

// Create or edit a job post inside the employer portal (side menu and top bar stay visible).
// /employer/jobs/new and /employer/jobs/[id]/edit. Exit or save returns to the jobs table.
// Author: Ryan Naidji
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authFetch } from "@/app/util/session";
import useGetEmployer from "@/hooks/useGetEmployer";
import JobPostWizard, { type WizardJob } from "../../employer-dashboard/JobPostWizard";

export default function JobPostPage({ jobId }: { jobId?: string }) {
  const router = useRouter();
  const { data: employer } = useGetEmployer();
  const companyName = String((employer as { profile?: { companyName?: string } } | null)?.profile?.companyName ?? "Your company");
  const [previousJobs, setPreviousJobs] = useState<WizardJob[] | null>(null);
  const [job, setJob] = useState<WizardJob | null | undefined>(jobId ? undefined : null);
  const [error, setError] = useState<string | null>(null);

  // Previous jobs are offered as templates on the first step
  useEffect(() => {
    authFetch("/api/v1/jobs/employer/my-jobs?limit=100&sort=newest")
      .then((r) => (r.ok ? r.json() : { jobs: [] }))
      .then((d) => setPreviousJobs(d.jobs ?? []))
      .catch(() => setPreviousJobs([]));
  }, []);

  useEffect(() => {
    if (!jobId) return;
    authFetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(r.status === 404 ? "This job no longer exists." : d?.message || "Could not load the job");
        setJob(d.job);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the job"));
  }, [jobId]);

  const back = () => router.push("/employer/jobs");

  if (error) {
    return (
      <div className="emp-card emp-empty">
        <h1 style={{ fontSize: "1.35rem" }}>{error}</h1>
        <Link href="/employer/jobs" className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Back to jobs</Link>
      </div>
    );
  }
  if (previousJobs === null || job === undefined) return <p className="emp-muted" role="status">Loading…</p>;

  return (
    <JobPostWizard
      key={jobId ?? "new"}
      companyName={companyName}
      previousJobs={previousJobs}
      editingJob={job}
      onClose={back}
      onSaved={back}
    />
  );
}
