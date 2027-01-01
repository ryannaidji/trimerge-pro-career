import type { Metadata } from "next";
import { RequireRole } from "@/app/components/ui/RouteGuards";
import EmployerShell from "./EmployerShell";

export const metadata: Metadata = {
  title: { default: "Employer", template: "%s | Employer | TriMergePRO Careers" },
  description: "Post TriMerge jobs, review candidates and manage TriMerge hiring.",
  robots: { index: false, follow: false },
};

export default function EmployerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole allow={["EMPLOYER"]}>
      <EmployerShell>{children}</EmployerShell>
    </RequireRole>
  );
}
