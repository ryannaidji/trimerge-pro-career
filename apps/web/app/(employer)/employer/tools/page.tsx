import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, FileText, Settings, UserSearch } from "lucide-react";
import { EmployerPageHeader } from "../EmployerShell";

export const metadata: Metadata = { title: "Tools" };

const TOOLS = [
  { icon: FileText, title: "Job description assistant", text: "Draft a job description from the job title and check it for biased wording. Available in the job-post wizard.", href: "/employer/jobs/new", cta: "Create a job post" },
  { icon: UserSearch, title: "Talent search", text: "Find candidates by role, skills and location among profiles visible to employers.", href: "/employer/talent-search", cta: "Search candidates" },
  { icon: Building2, title: "Company profile", text: "Update your company details and logo shown on your job posts.", href: "/employer/company", cta: "Edit company profile" },
  { icon: Settings, title: "Account settings", text: "Change your password or delete your account.", href: "/settings", cta: "Open settings" },
];

export default function Page() {
  return (
    <>
      <EmployerPageHeader title="Tools" />
      <ul className="emp-card-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {TOOLS.map(({ icon: Icon, title, text, href, cta }) => (
          <li key={title} className="emp-card" style={{ padding: "1.4rem 1.5rem", display: "grid", gap: "0.9rem", alignContent: "start" }}>
            <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, background: "#eef4ff", color: "var(--tp-primary)", display: "grid", placeItems: "center" }}><Icon size={22} /></span>
            <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{title}</h2>
            <p style={{ margin: 0, color: "#595959", fontSize: "0.92rem", lineHeight: 1.55 }}>{text}</p>
            <Link href={href} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontWeight: 700, color: "var(--tp-primary)", textDecoration: "none" }}>
              {cta} <ArrowRight size={15} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
