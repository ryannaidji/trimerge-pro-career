"use client";

// Employer portal shell (inspired by Indeed for Employers, see docs/employer-portal-redesign.md):
// left icon rail that expands to labels, top bar with the account menu, and the page content.
// Author: Ryan Naidji
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, BriefcaseBusiness, Building2, CalendarDays, ChevronDown, FolderOpen, Home,
  LogOut, Menu, Plus, Settings, UserSearch, Users,
} from "lucide-react";
import { useUser } from "@/contexts/userContext/userContext";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>; exact?: boolean };

export const EMPLOYER_NAV: NavItem[] = [
  { href: "/employer", label: "Home", icon: Home, exact: true },
  { href: "/employer/jobs", label: "Jobs", icon: BriefcaseBusiness },
  { href: "/employer/talent-search", label: "Talent search", icon: UserSearch },
  { href: "/employer/candidates", label: "Candidates", icon: Users },
  { href: "/employer/interviews", label: "Interviews", icon: CalendarDays },
  { href: "/employer/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/employer/tools", label: "Tools", icon: FolderOpen },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  // "Create new" lives under /employer/jobs/new but has its own button
  if (item.href === "/employer/jobs" && pathname.startsWith("/employer/jobs/new")) return false;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export default function EmployerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { state, logout } = useUser();
  const user = state.user;
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Close the account menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenuOpen(false); menuButtonRef.current?.focus(); }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);

  // Collapse the expanded rail and close the menu after navigating
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setExpanded(false);
    setMenuOpen(false);
  }

  const createActive = pathname.startsWith("/employer/jobs/new");

  return (
    <div className="emp-shell">
      <nav className={`emp-rail${expanded ? " emp-rail--open" : ""}`} aria-label="Employer navigation">
        <button
          type="button"
          className="emp-rail-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse navigation" : "Expand navigation"}
        >
          <Menu size={20} aria-hidden />
        </button>
        <Link href="/employer/jobs/new" className={`emp-rail-create${createActive ? " is-active" : ""}`} aria-current={createActive ? "page" : undefined} title="Create new job post">
          <Plus size={20} aria-hidden />
          <span className="emp-rail-label">Create new</span>
        </Link>
        <ul className="emp-rail-list">
          {EMPLOYER_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link href={item.href} className={`emp-rail-link${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} title={item.label}>
                  <Icon size={20} aria-hidden />
                  <span className="emp-rail-label">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="emp-body">
        <header className="emp-topbar">
          <Link href="/employer" className="emp-logo" aria-label="TriMergePRO Careers employer home">
            <Image src="/Logo.png" alt="TriMergePRO Logo" width={190} height={84} style={{ objectFit: "contain", height: "2.2rem", width: "auto" }} priority />
          </Link>
          <div className="emp-topbar-actions">
            <Link href="/employer/jobs/new" className="emp-topbar-post">
              <Plus size={16} aria-hidden /> Post a job
            </Link>
            <div ref={menuRef} style={{ position: "relative" }}>
              <button
                ref={menuButtonRef}
                type="button"
                className="emp-account-btn"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-controls="employer-account-menu"
                aria-label={`Account menu${user?.email ? ` (${user.email})` : ""}`}
              >
                <span aria-hidden="true" className="emp-avatar">{(user?.profile?.firstName ?? user?.email ?? "E").charAt(0).toUpperCase()}</span>
                <span className="emp-account-email">{user?.email ?? "Account"}</span>
                <ChevronDown size={16} aria-hidden />
              </button>
              {menuOpen && (
                <ul id="employer-account-menu" className="emp-account-menu">
                  <li><Link href="/employer/company"><Building2 size={15} aria-hidden /> Company profile</Link></li>
                  <li><Link href="/settings"><Settings size={15} aria-hidden /> Settings</Link></li>
                  <li>
                    <button type="button" onClick={() => { setMenuOpen(false); logout(); }} className="emp-logout">
                      <LogOut size={15} aria-hidden /> Log out
                    </button>
                  </li>
                </ul>
              )}
            </div>
          </div>
        </header>
        <div className="emp-content">{children}</div>
      </div>
    </div>
  );
}

// Page header used by every employer page: title, pill sub-tabs and an optional action (Indeed pattern)
export function EmployerPageHeader({ title, tabs, action }: {
  title: string;
  tabs?: { href: string; label: string }[];
  action?: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  return (
    <div className="emp-page-header">
      <h1>{title}</h1>
      {tabs && tabs.length > 0 && (
        <ul className="emp-subtabs">
          {tabs.map((t) => {
            const active = pathname === t.href;
            return (
              <li key={t.href}>
                <Link href={t.href} className={active ? "is-active" : undefined} aria-current={active ? "page" : undefined}>{t.label}</Link>
              </li>
            );
          })}
        </ul>
      )}
      {action && <div className="emp-page-action">{action}</div>}
    </div>
  );
}
