"use client";

// Employer portal shell (docs/employer-portal.md): one white top bar with the logo, the section
// tabs, "Post a job", Help, Notifications, the account menu and Ask TriMerge; the pages use the
// full width below it. On phones the tabs scroll sideways under the logo row.
// Author: Ryan Naidji
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Bell, Bot, BriefcaseBusiness, CalendarDays, ChevronDown, CircleHelp, FolderOpen, Home,
  LogOut, Mail, Plus, Settings, UserSearch, Users,
} from "lucide-react";
import { useUser } from "@/contexts/userContext/userContext";
import { authFetch } from "@/app/util/session";
import { openAskTriMerge } from "@/app/components/ui/AskTriMergeAI";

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
  const createActive = pathname.startsWith("/employer/jobs/new");
  const name = [user?.profile?.firstName, user?.profile?.lastName].filter(Boolean).join(" ");
  const initials = (name || user?.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  return (
    <div className="emp-shell">
      <header className="emp-top">
        <div className="emp-top-row">
          <Link href="/employer" className="emp-top-brand" aria-label="TriMergePRO Careers employer home">
            <Image src="/Logo.png" alt="TriMergePRO Logo" width={190} height={84} style={{ objectFit: "contain" }} priority />
            <span className="emp-top-tag">Recruiting</span>
          </Link>
          <nav className="emp-tabs" aria-label="Employer navigation">
            <ul>
              {EMPLOYER_NAV.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link href={item.href} className={active ? "is-active" : undefined} aria-current={active ? "page" : undefined}>{item.label}</Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="emp-topbar-actions">
            <Link href="/employer/jobs/new" className={`emp-post-btn${createActive ? " is-active" : ""}`} aria-label="Post a job" aria-current={createActive ? "page" : undefined}>
              <Plus size={17} aria-hidden /> <span className="emp-post-label">Post a job</span>
            </Link>
            <TopMenu id="employer-help-menu" label="Help" icon={<CircleHelp size={19} aria-hidden />}>
              <li><button type="button" onClick={() => openAskTriMerge()}><Bot size={15} aria-hidden /> Ask TriMerge a question</button></li>
              <li><a href="mailto:careers@trimergeconsulting.com?subject=Employer%20support"><Mail size={15} aria-hidden /> Contact TriMerge support</a></li>
              <li><Link href="/privacy-policy">Privacy policy</Link></li>
              <li><Link href="/terms-of-use">Terms of use</Link></li>
              <li><Link href="/accessibility-statement">Accessibility statement</Link></li>
            </TopMenu>
            <NotificationsMenu pathname={pathname} />
            <button type="button" className="emp-top-btn" aria-label="Ask TriMerge" title="Ask TriMerge" onClick={() => openAskTriMerge()}>
              <Bot size={19} aria-hidden />
            </button>
            <TopMenu
              id="employer-account-menu"
              label={`Account menu${user?.email ? ` (${user.email})` : ""}`}
              icon={<span className="emp-avatar" aria-hidden="true">{initials}</span>}
              chevron
            >
              <li className="emp-menu-who"><strong>{name || "TriMerge recruiter"}</strong><span>{user?.email ?? ""}</span></li>
              <li><Link href="/settings"><Settings size={15} aria-hidden /> Settings</Link></li>
              <li><button type="button" onClick={() => logout()} className="emp-logout"><LogOut size={15} aria-hidden /> Log out</button></li>
            </TopMenu>
          </div>
        </div>
      </header>
      <div className="emp-content">{children}</div>
    </div>
  );
}

// Top bar dropdown (Help, Notifications, account): Escape or an outside click closes it, and so does using an item
function TopMenu({ id, label, icon, text, showLabel = false, chevron = false, badge, onOpen, children }: {
  id: string;
  label: string;
  icon: React.ReactNode;
  text?: React.ReactNode;
  showLabel?: boolean;
  chevron?: boolean;
  badge?: number;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} className="emp-topmenu">
      <button
        ref={btn}
        type="button"
        className="emp-top-btn"
        aria-expanded={open}
        aria-controls={id}
        // Always named: on phones only the icon is visible
        aria-label={label}
        onClick={() => { if (!open) onOpen?.(); setOpen((o) => !o); }}
      >
        <span className="emp-topbar-icon">
          {icon}
          {badge ? <span className="emp-badge" aria-hidden="true">{badge > 99 ? "99+" : badge}</span> : null}
        </span>
        {showLabel && <span className="emp-topbar-text">{label}</span>}
        {text}
        {chevron && <ChevronDown size={16} aria-hidden />}
      </button>
      {open && (
        <ul id={id} className="emp-account-menu" onClick={(e) => { if ((e.target as HTMLElement).closest("a,button")) setOpen(false); }}>
          {children}
        </ul>
      )}
    </div>
  );
}

type NewApplication = { id: string; createdAt: string; candidate: { name: string }; job: { id: string; title: string } | null };

// Notifications: applications awaiting review (stage "New"), newest first. The badge is their number.
function NotificationsMenu({ pathname }: { pathname: string }) {
  const [items, setItems] = useState<NewApplication[] | null>(null);
  const [count, setCount] = useState(0);
  const load = useCallback(async () => {
    const res = await authFetch("/api/v1/applications/employer?status=PENDING&limit=5").catch(() => null);
    if (!res || !res.ok) return;
    const data = await res.json();
    setItems(data.applications ?? []);
    setCount(data.counts?.PENDING ?? 0);
  }, []);
  // Refresh on each page change so the badge follows reviews done elsewhere in the portal
  useEffect(() => { void load(); }, [load, pathname]);
  const headingId = useId();
  return (
    <TopMenu
      id="employer-notifications-menu"
      label={count ? `Notifications, ${count} new application${count === 1 ? "" : "s"}` : "Notifications"}
      icon={<Bell size={18} aria-hidden />}
      badge={count}
      onOpen={() => void load()}
    >
      <li className="emp-menu-heading" id={headingId}>{count ? `${count} application${count === 1 ? "" : "s"} awaiting review` : "No new applications"}</li>
      {(items ?? []).map((a) => (
        <li key={a.id}>
          <Link href={`/employer/candidates/${a.id}`} className="emp-notif">
            <span><strong>{a.candidate.name}</strong> applied to {a.job?.title ?? "a job"}</span>
            <span className="emp-muted">{new Date(a.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
          </Link>
        </li>
      ))}
      <li><Link href="/employer/candidates">See all candidates</Link></li>
    </TopMenu>
  );
}

// Page header used by every employer page: title, underlined sub-tabs and an optional action
export function EmployerPageHeader({ title, tabs, action }: {
  title: string;
  // `active` overrides the pathname match (for tabs that differ only by query string)
  tabs?: { href: string; label: string; active?: boolean }[];
  action?: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  return (
    <div className="emp-page-header">
      <h1>{title}</h1>
      {tabs && tabs.length > 0 && (
        <ul className="emp-subtabs">
          {tabs.map((t) => {
            const active = t.active ?? pathname === t.href;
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
