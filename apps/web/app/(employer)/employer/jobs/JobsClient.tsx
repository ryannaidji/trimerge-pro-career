"use client";

// Employer portal "Jobs" page: header with sub-tabs and the jobs table.
// Creating and editing open the job-post page (/employer/jobs/new, /employer/jobs/<id>/edit).
// Author: Ryan Naidji
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { EmployerPageHeader } from "../EmployerShell";
import EmployerJobsTable from "./EmployerJobsTable";

export default function JobsClient() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <div>
      <EmployerPageHeader
        title="Jobs"
        tabs={[{ href: "/employer/jobs", label: "All jobs" }, { href: "/employer/jobs/tags", label: "Tags" }]}
        action={
          <Link href="/employer/jobs/new" className="tp-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
            <Plus size={14} aria-hidden />
            Post a Job
          </Link>
        }
      />
      <EmployerJobsTable
        refreshKey={refreshKey}
        onEdit={(job) => router.push(`/employer/jobs/${encodeURIComponent(String(job.id ?? job._id ?? ""))}/edit`)}
        onChanged={() => setRefreshKey((k) => k + 1)}
      />
    </div>
  );
}
