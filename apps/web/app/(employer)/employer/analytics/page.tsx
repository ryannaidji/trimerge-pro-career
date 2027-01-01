import type { Metadata } from "next";
import EmployerOverview from "@/app/components/ui/EmployerOverview";
import { EmployerPageHeader } from "../EmployerShell";

export const metadata: Metadata = { title: "Analytics" };

// Detailed analytics (applications per job, hiring funnel, time to hire) are planned for phase 4
export default function Page() {
  return (
    <>
      <EmployerPageHeader title="Analytics" />
      <EmployerOverview />
      <div className="emp-card emp-empty">
        <h2>More analytics are coming soon</h2>
        <p>Applications per job, the hiring funnel and time to hire will appear here.</p>
      </div>
    </>
  );
}
