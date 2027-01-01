import type { Metadata } from "next";
import Link from "next/link";
import { EmployerPageHeader } from "../EmployerShell";

export const metadata: Metadata = { title: "Interviews" };

// Interview scheduling is planned for phase 4 (docs/employer-portal-redesign.md)
export default function Page() {
  return (
    <>
      <EmployerPageHeader title="Interviews" />
      <div className="emp-card emp-empty">
        <h2>Interview scheduling is coming soon</h2>
        <p>You will be able to schedule interviews from a candidate and see upcoming, pending and past interviews here.</p>
        <p>For now, move a candidate to <strong>Shortlisted</strong> in Candidates and contact them by email.</p>
        <Link href="/employer/candidates" className="tp-btn-primary" style={{ display: "inline-flex", marginTop: "0.5rem" }}>Go to candidates</Link>
      </div>
    </>
  );
}
