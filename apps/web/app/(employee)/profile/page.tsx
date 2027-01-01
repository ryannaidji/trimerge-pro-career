"use client";

// Profile (job-board style): a centered header (photo or initials, name, location, phone and
// email, "Recruiters can find you" setting), then two tabs.
//  - Resume: the resume card with a first-page preview (full preview in a window), then the work
//    history and qualifications.
//  - Preferences: job titles, pay, commute, remote, job types, schedule, work areas, relocation
//    and availability; each opens its own small form.
// The pencil next to the name opens "About you" (photo, contact information, location, links,
// work authorization) with one Save button.
// See docs/simplified-candidate-pages.md. Author: Ryan Naidji
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Banknote, Briefcase, CalendarDays, Camera, Car, ChevronDown, ChevronRight, Clock, Eye, EyeOff, FileText, House, LayoutGrid,
  MapPin, MoreHorizontal, Pencil, Plus, UserRound, X,
} from "lucide-react";
import { authFetch } from "@/app/util/session";
import { openProtectedFile } from "@/app/util/files";
import { formatAsYouType, formatPhone, toE164 } from "@/app/util/phone";
import { JOB_DEPARTMENTS, departmentLabel } from "@/app/util/departments";
import { useUser } from "@/contexts/userContext/userContext";
import Dialog from "@/app/components/ui/Dialog";
import PdfPreview from "@/app/components/ui/PdfPreview";
import { COUNTRY_DIAL_CODES, YEARS_OF_EXPERIENCE_OPTIONS } from "@/app/(authentication)/(candidateAuth)/personal-information/step-one/constants";
import {
  CLEARANCE_OPTIONS, EDUCATION_OPTIONS, JOB_TYPE_OPTIONS, PAY_PERIOD_OPTIONS, WORK_SCHEDULE_OPTIONS, labelOf,
} from "@/app/(authentication)/(candidateAuth)/personal-information/onboardingOptions";

type Experience = {
  title: string;
  employer?: string | null;
  location?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  current?: boolean;
  description?: string | null;
};

type Profile = {
  headline?: string | null;
  phoneNumber?: string | null;
  phoneVisible?: boolean;
  location?: string;
  jobTitleOrDesiredRole?: string;
  desiredJobTitles?: string[];
  yearsOfExperience?: string;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  skills?: string[];
  professionalSummary?: string;
  searchable?: boolean;
  resumeUrl?: string;
  resumeOriginalName?: string;
  resumeMimeType?: string;
  resumeUploadedAt?: string;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  willingToRelocate?: boolean;
  desiredJobTypes?: string[];
  desiredWorkSettings?: string[];
  workSchedules?: string[];
  workAreas?: string[];
  desiredPayMin?: number | null;
  desiredPayPeriod?: string | null;
  availability?: string | null;
  workAuthorized?: boolean | null;
  requiresSponsorship?: boolean | null;
  securityClearance?: string | null;
  recentJobTitle?: string | null;
  recentEmployer?: string | null;
  educationLevel?: string | null;
  experiences?: Experience[];
};

const TABS = [
  { key: "resume", label: "Resume" },
  { key: "preferences", label: "Preferences" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const yesNo = (v?: boolean | null) => (v === true ? "Yes" : v === false ? "No" : "");
const field: React.CSSProperties = { padding: "0.65rem 0.85rem", borderRadius: 10, border: "1px solid #94a3b8", fontSize: "1rem", width: "100%", minWidth: 0, boxSizing: "border-box", background: "#fff" };
const labelStyle: React.CSSProperties = { display: "grid", gap: "0.35rem", fontWeight: 700, fontSize: "0.95rem", color: "#0f172a", minWidth: 0 };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(11rem, 100%), 1fr))", gap: "0.75rem" };

// "Montréal, QC, CA" (the header) and "Montréal, QC" (the About you field)
const cityState = (p: Profile) => (p.city ? [p.city, p.state].filter(Boolean).join(", ") : p.location ?? "");
const headerPlace = (p: Profile) => {
  const place = cityState(p);
  return place && p.country && !place.endsWith(p.country) ? `${place}, ${p.country}` : place;
};

// "2021-07" -> "Jul 2021"
const monthLabel = (m?: string | null) => {
  if (!m) return "";
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, (mo || 1) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
};
const dateRange = (e: Experience) => {
  const end = e.current ? "Present" : monthLabel(e.endDate);
  const start = monthLabel(e.startDate);
  return start || end ? `${start || "?"} – ${end || "?"}` : "";
};

/** Desired titles: the list, or the single onboarding title for older profiles. */
const titlesOf = (p: Profile) => (p.desiredJobTitles?.length ? p.desiredJobTitles : p.jobTitleOrDesiredRole ? [p.jobTitleOrDesiredRole] : []);
/** Work history: the list, or the onboarding "most recent job" for older profiles. */
const historyOf = (p: Profile): Experience[] =>
  p.experiences?.length ? p.experiences : p.recentJobTitle ? [{ title: p.recentJobTitle, employer: p.recentEmployer, current: true }] : [];

/** "+1 (786) 798-1255" -> the country code entry and the rest of the number. */
function splitPhone(phone: string | null | undefined, country: string) {
  const byCountry = COUNTRY_DIAL_CODES.find((c) => c.iso2 === country) ?? COUNTRY_DIAL_CODES[0];
  if (!phone) return { iso2: byCountry.iso2, number: "" };
  const trimmed = phone.trim();
  if (trimmed.startsWith("+")) {
    // The candidate's own country first (+1 is shared by the US and Canada), then the longest code
    const codes = [byCountry, ...[...COUNTRY_DIAL_CODES].sort((a, b) => b.dialCode.length - a.dialCode.length)];
    const match = codes.find((c) => trimmed.startsWith(c.dialCode));
    if (match) return { iso2: match.iso2, number: trimmed.slice(match.dialCode.length).trim() };
  }
  return { iso2: byCountry.iso2, number: trimmed };
}

// The profile photo (private file, fetched with the user's token), or the initials
function ProfilePhoto({ url, initials, size }: { url?: string | null; initials: string; size: "lg" | "sm" }) {
  const [loaded, setLoaded] = useState<{ url: string; src: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    authFetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ url, src: objectUrl });
      })
      .catch(() => { if (!cancelled) setLoaded({ url, src: null }); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);
  const src = url && loaded?.url === url ? loaded.src : null;
  return (
    <span className={`pv-photo pv-photo--${size}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private image from a blob URL */}
      {src ? <img src={src} alt="Profile photo" /> : <span aria-hidden="true">{initials || "?"}</span>}
    </span>
  );
}

// An on/off setting saved at once: a real checkbox (role=switch) drawn as a toggle
function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="pv-switch-wrap">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="pv-switch" aria-hidden="true">{checked ? null : <X size={14} />}</span>
    </span>
  );
}

// The resume file loaded once for the thumbnail and the full preview (PDF only)
function useResumeData(url?: string, name?: string, mime?: string) {
  const isPdf = !!url && (mime === "application/pdf" || /\.pdf$/i.test(name ?? "") || /\.pdf$/i.test(url));
  const [loaded, setLoaded] = useState<{ url: string; data: ArrayBuffer | null } | null>(null);
  useEffect(() => {
    if (!isPdf || !url) return;
    let cancelled = false;
    authFetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.arrayBuffer();
        if (!cancelled) setLoaded({ url, data });
      })
      .catch(() => { if (!cancelled) setLoaded({ url, data: null }); });
    return () => { cancelled = true; };
  }, [isPdf, url]);
  return { isPdf, data: url && loaded?.url === url ? loaded.data : undefined };
}

type AboutDraft = {
  firstName: string; lastName: string; headline: string; dial: string; phone: string; phoneVisible: boolean;
  country: string; place: string; linkedinUrl: string; portfolioUrl: string;
  workAuthorized: boolean | null; requiresSponsorship: boolean | null; showWorkAuth: boolean;
};

export default function MyProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [tab, setTab] = useState<TabKey>("resume");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Preferences and qualifications: the one item being edited, and the fields it saves
  const [editing, setEditing] = useState<{ key: string; fields: (keyof Profile)[] } | null>(null);
  const [draft, setDraft] = useState<Profile>({});
  const [skillsText, setSkillsText] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [saving, setSaving] = useState(false);
  // Work history editor: index of the entry being edited, or "new"
  const [expEditing, setExpEditing] = useState<number | "new" | null>(null);
  const [expDraft, setExpDraft] = useState<Experience>({ title: "" });
  // Windows
  const [aboutOpen, setAboutOpen] = useState(false);
  const [about, setAbout] = useState<AboutDraft | null>(null);
  const [aboutError, setAboutError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visibleChoice, setVisibleChoice] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [resumeMenu, setResumeMenu] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { state, setUser } = useUser();
  const u = state.user;
  const firstName = String(u?.profile?.firstName ?? u?.firstName ?? "");
  const lastName = String(u?.profile?.lastName ?? u?.lastName ?? "");
  const name = [firstName, lastName].filter(Boolean).join(" ");
  const initials = [firstName, lastName].map((w) => w.charAt(0)).join("").toUpperCase();
  const avatarUrl = (u?.profile?.avatarUrl as string | undefined) || null;
  const resume = useResumeData(profile?.resumeUrl, profile?.resumeOriginalName, profile?.resumeMimeType);

  useEffect(() => {
    authFetch("/api/v1/candidates/me")
      .then(async (res) => {
        const data = await res.json();
        if (res.status === 404) return setProfile({ searchable: true, country: "US" });
        if (!res.ok) throw new Error(data?.message || "Could not load your profile");
        const p = (data.profile ?? {}) as Profile;
        setProfile({ ...p, country: p.country || "US", searchable: p.searchable !== false });
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load your profile"));
  }, []);

  // Open the tab named in the address (?tab=preferences)
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (TABS.some((x) => x.key === t)) setTab(t as TabKey);
  }, []);

  // The resume "…" menu closes on a click elsewhere and with Escape
  useEffect(() => {
    if (!resumeMenu) return;
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setResumeMenu(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setResumeMenu(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [resumeMenu]);

  function selectTab(key: TabKey) {
    setTab(key);
    setEditing(null);
    setExpEditing(null);
    setMessage(null);
    window.history.replaceState(null, "", `/profile?tab=${key}`);
  }

  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  function onTabKey(e: React.KeyboardEvent, index: number) {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + TABS.length) % TABS.length;
    selectTab(TABS[next].key);
    tabRefs.current[next]?.focus();
  }

  async function put(payload: Record<string, unknown>) {
    const res = await authFetch("/api/v1/candidates/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const details = data?.errors ? Object.entries(data.errors).map(([k, v]) => `${k}: ${(v as string[]).join(", ")}`).join("; ") : "";
      throw new Error(details ? `Please check: ${details}` : data?.message || "Could not save");
    }
    // A new first or last name: keep the signed-in user (other pages) in step
    if (data.user && u) setUser({ ...u, profile: { ...(u.profile ?? {}), ...data.user } });
    return (data.profile ?? null) as Profile | null;
  }

  // ---------- About you ----------
  function openAbout() {
    if (!profile) return;
    const { iso2, number } = splitPhone(profile.phoneNumber, profile.country ?? "US");
    setAbout({
      firstName, lastName, headline: profile.headline ?? "", dial: iso2, phone: formatAsYouType(number, iso2), phoneVisible: profile.phoneVisible !== false,
      country: profile.country ?? "US", place: cityState(profile), linkedinUrl: profile.linkedinUrl ?? "", portfolioUrl: profile.portfolioUrl ?? "",
      workAuthorized: profile.workAuthorized ?? null, requiresSponsorship: profile.requiresSponsorship ?? null,
      showWorkAuth: profile.workAuthorized != null || profile.requiresSponsorship != null,
    });
    setAboutError(null);
    setAboutOpen(true);
  }

  async function saveAbout(e: React.FormEvent) {
    e.preventDefault();
    if (!about) return;
    const [city, ...rest] = about.place.split(",").map((s) => s.trim());
    // Stored as "+17867981255"; refused when it is not a real number for that country code
    const phoneNumber = about.phone.trim() ? toE164(about.phone, about.dial) : "";
    if (phoneNumber === null) {
      setAboutError("Enter a valid phone number for the selected country code.");
      return;
    }
    const payload = {
      firstName: about.firstName.trim(), lastName: about.lastName.trim(), headline: about.headline.trim(),
      phoneNumber, phoneVisible: about.phoneVisible,
      country: about.country, city: city ?? "", state: rest.join(", "),
      linkedinUrl: about.linkedinUrl.trim(), portfolioUrl: about.portfolioUrl.trim(),
      workAuthorized: about.workAuthorized, requiresSponsorship: about.requiresSponsorship,
    };
    setSaving(true);
    setAboutError(null);
    try {
      const saved = await put(payload);
      setProfile((p) => ({ ...(p ?? {}), ...payload, ...(saved ?? {}) }));
      setAboutOpen(false);
      setMessage({ kind: "ok", text: "Saved." });
    } catch (err) {
      setAboutError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  // Profile photo: upload or replace, or remove (the initials come back)
  async function changePhoto(file: File | null, remove = false) {
    if (photoRef.current) photoRef.current.value = "";
    if ((!file && !remove) || !u) return;
    setPhotoBusy(true);
    setMessage(null);
    try {
      let res: Response;
      if (remove) {
        res = await authFetch("/api/v1/candidates/me/photo", { method: "DELETE" });
      } else {
        const fd = new FormData();
        fd.append("photo", file!);
        res = await authFetch("/api/v1/candidates/me/photo", { method: "POST", body: fd });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not save your photo");
      setUser({ ...u, profile: { ...(u.profile ?? {}), avatarUrl: data.avatarUrl ?? undefined } });
      setMessage({ kind: "ok", text: data.avatarUrl ? "Photo updated." : "Photo removed." });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not save your photo" });
    } finally {
      setPhotoBusy(false);
    }
  }

  // ---------- Profile settings (visibility) ----------
  async function saveVisibility(e: React.FormEvent) {
    e.preventDefault();
    await saveNow({ searchable: visibleChoice }, { searchable: profile?.searchable !== false });
    setSettingsOpen(false);
  }

  // Settings saved at once: visibility and "available to start immediately"
  async function saveNow(patch: Partial<Profile>, undo: Partial<Profile>) {
    setProfile((p) => ({ ...(p ?? {}), ...patch }));
    try {
      await put(patch as Record<string, unknown>);
    } catch (err) {
      setProfile((p) => ({ ...(p ?? {}), ...undo }));
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not save" });
    }
  }

  // ---------- Preferences and qualifications: one item at a time ----------
  function startEdit(key: string, fields: (keyof Profile)[]) {
    if (!profile) return;
    setDraft({ ...profile, desiredJobTitles: titlesOf(profile) });
    setSkillsText((profile.skills ?? []).join(", "));
    setTitleInput("");
    setExpEditing(null);
    setEditing({ key, fields });
    setMessage(null);
  }

  const set = (key: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setMessage(null);
    const pending = titleInput.trim();
    const titles = draft.desiredJobTitles ?? [];
    const next: Profile = {
      ...draft,
      skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean),
      // A title typed but not added with "Add" still counts
      desiredJobTitles: pending && !titles.includes(pending) ? [...titles, pending] : titles,
    };
    const payload: Record<string, unknown> = {};
    for (const key of editing.fields) {
      const v = next[key];
      payload[key] = typeof v === "string" ? v.trim() : v ?? (Array.isArray(profile?.[key]) ? [] : null);
    }
    if (editing.fields.includes("desiredPayMin")) payload.desiredPayPeriod = next.desiredPayMin != null ? next.desiredPayPeriod || "YEAR" : "";
    if (editing.fields.includes("willingToRelocate")) payload.willingToRelocate = next.willingToRelocate === true;
    try {
      const saved = await put(payload);
      const changed = Object.fromEntries(editing.fields.map((k) => [k, next[k]]));
      setProfile((p) => ({ ...(p ?? {}), ...changed, ...(saved ?? {}) }));
      setEditing(null);
      setTitleInput("");
      setMessage({ kind: "ok", text: "Saved." });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not save" });
    } finally {
      setSaving(false);
    }
  }

  function addTitle() {
    const t = titleInput.trim();
    if (!t) return;
    setDraft((d) => {
      const list = d.desiredJobTitles ?? [];
      return { ...d, desiredJobTitles: list.includes(t) ? list : [...list, t] };
    });
    setTitleInput("");
  }

  // ---------- Work history ----------
  async function saveHistory(list: Experience[], done: string) {
    setSaving(true);
    setMessage(null);
    try {
      const saved = await put({ experiences: list });
      setProfile((p) => ({ ...(p ?? {}), experiences: list, ...(saved ?? {}) }));
      setExpEditing(null);
      setMessage({ kind: "ok", text: done });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not save" });
    } finally {
      setSaving(false);
    }
  }

  function editExperience(index: number | "new") {
    if (!profile) return;
    setEditing(null);
    setMessage(null);
    setExpDraft(index === "new" ? { title: "", current: false } : { ...historyOf(profile)[index] });
    setExpEditing(index);
  }

  function submitExperience(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || expEditing === null) return;
    const entry: Experience = {
      ...expDraft,
      title: expDraft.title.trim(),
      startDate: expDraft.startDate || null,
      endDate: expDraft.current ? null : expDraft.endDate || null,
    };
    const list = [...historyOf(profile)];
    if (expEditing === "new") list.unshift(entry);
    else list[expEditing] = entry;
    void saveHistory(list, "Saved.");
  }

  function removeExperience(index: number) {
    if (!profile) return;
    const entry = historyOf(profile)[index];
    if (!window.confirm(`Remove "${entry.title}" from your experience?`)) return;
    void saveHistory(historyOf(profile).filter((_, i) => i !== index), "Removed.");
  }

  // ---------- Resume ----------
  async function uploadResume(file: File | null) {
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("resume", file);
      const res = await authFetch("/api/v1/resumes/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not upload your resume");
      setProfile((p) => ({
        ...(p ?? {}), resumeUrl: data.resume?.resumeUrl, resumeOriginalName: data.resume?.originalName,
        resumeMimeType: data.resume?.mimeType ?? file.type, resumeUploadedAt: new Date().toISOString(),
      }));
      setMessage({ kind: "ok", text: "Resume updated." });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not upload your resume" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const p = profile;
  const pay = p?.desiredPayMin != null ? `$${p.desiredPayMin.toLocaleString("en-US")} ${labelOf(PAY_PERIOD_OPTIONS, p.desiredPayPeriod || "YEAR")}` : "";
  const history = p ? historyOf(p) : [];
  const visible = p?.searchable !== false;

  const formButtons = (
    <div style={{ display: "flex", gap: "0.6rem" }}>
      <button type="submit" className="tp-btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      <button type="button" className="tp-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
    </div>
  );
  const chips = (values: string[]) => <ul className="pv-chips">{values.map((v) => <li key={v}>{v}</li>)}</ul>;
  const checkboxGroup = (key: "desiredJobTypes" | "workSchedules" | "workAreas", legend: string, options: readonly { value: string; label: string }[]) => {
    const list = draft[key] ?? [];
    return (
      <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
        <legend className="sr-only">{legend}</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1.1rem" }}>
          {options.map((o) => (
            <label key={o.value} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
              <input type="checkbox" checked={list.includes(o.value)} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.checked ? [...list, o.value] : list.filter((v) => v !== o.value) }))} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  };
  // Commute (on-site, hybrid) and Remote share one stored list
  const settingToggle = (value: string, label: string) => {
    const list = draft.desiredWorkSettings ?? [];
    return (
      <label key={value} style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center" }}>
        <input type="checkbox" checked={list.includes(value)} onChange={(e) => setDraft((d) => ({ ...d, desiredWorkSettings: e.target.checked ? [...list, value] : list.filter((v) => v !== value) }))} />
        {label}
      </label>
    );
  };

  // One preference: icon, name, pencil (or + when empty); the value below, or its form
  const prefItem = (key: string, Icon: typeof Plus, label: string, values: string[], fields: (keyof Profile)[], editor: React.ReactNode) => {
    const open = editing?.key === key;
    const hasValue = values.length > 0;
    return (
      <section key={key} className="pv-pref" aria-labelledby={`pref-${key}`}>
        <div className="pv-pref-head">
          <Icon size={18} aria-hidden="true" />
          <h3 id={`pref-${key}`}>{label}</h3>
          {!open && (
            <button type="button" className="pv-icon-btn" onClick={() => startEdit(key, fields)} aria-label={`${hasValue ? "Edit" : "Add"} ${label.toLowerCase()}`}>
              {hasValue ? <Pencil size={18} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
            </button>
          )}
        </div>
        {open ? (
          <form onSubmit={save} className="pv-pref-box pv-pref-form">{editor}{formButtons}</form>
        ) : hasValue ? (
          <div className="pv-pref-box">{chips(values)}</div>
        ) : null}
      </section>
    );
  };

  // One qualification line: label, value and its own Edit
  const row = (key: string, label: string, view: string, fields: (keyof Profile)[], editor: React.ReactNode) => {
    const open = editing?.key === key;
    return (
      <div key={key} className={`pf-row${open ? " is-editing" : ""}`}>
        <dt>{label}</dt>
        <dd>
          {open ? (
            <form onSubmit={save} className="pf-row-form">{editor}{formButtons}</form>
          ) : (
            <>
              <span className={view ? "pf-row-value" : "pf-row-value pf-empty"}>{view || "Not set"}</span>
              <button type="button" className="pf-edit pf-row-edit" onClick={() => startEdit(key, fields)}>Edit<span className="sr-only"> {label}</span></button>
            </>
          )}
        </dd>
      </div>
    );
  };
  const selectInput = (key: keyof Profile, label: string, options: readonly { value: string; label: string }[]) => (
    <select style={field} aria-label={label} value={String(draft[key] ?? "")} onChange={set(key)} autoFocus>
      <option value="">Select</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  // The form for one work history entry (new, or the one being edited)
  const experienceForm = () => (
    <form onSubmit={submitExperience} className="pf-exp-form" aria-label={expEditing === "new" ? "New experience" : "Edit experience"}>
      <div style={grid}>
        <label style={labelStyle}>Job title<input style={field} required value={expDraft.title} onChange={(e) => setExpDraft((d) => ({ ...d, title: e.target.value }))} autoFocus /></label>
        <label style={labelStyle}>Company<input style={field} value={expDraft.employer ?? ""} onChange={(e) => setExpDraft((d) => ({ ...d, employer: e.target.value }))} /></label>
        <label style={labelStyle}>Location<input style={field} value={expDraft.location ?? ""} onChange={(e) => setExpDraft((d) => ({ ...d, location: e.target.value }))} placeholder="e.g. Miami, FL" /></label>
      </div>
      <div style={grid}>
        <label style={labelStyle}>Start<input style={field} type="month" value={expDraft.startDate ?? ""} onChange={(e) => setExpDraft((d) => ({ ...d, startDate: e.target.value }))} /></label>
        {!expDraft.current && <label style={labelStyle}>End<input style={field} type="month" value={expDraft.endDate ?? ""} min={expDraft.startDate ?? undefined} onChange={(e) => setExpDraft((d) => ({ ...d, endDate: e.target.value }))} /></label>}
      </div>
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
        <input type="checkbox" checked={expDraft.current === true} onChange={(e) => setExpDraft((d) => ({ ...d, current: e.target.checked }))} />
        I currently work here
      </label>
      <label style={labelStyle}>Description<textarea style={{ ...field, minHeight: "6rem", resize: "vertical" }} maxLength={2000} value={expDraft.description ?? ""} onChange={(e) => setExpDraft((d) => ({ ...d, description: e.target.value }))} /></label>
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <button type="submit" className="tp-btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        <button type="button" className="tp-btn-secondary" onClick={() => setExpEditing(null)}>Cancel</button>
      </div>
    </form>
  );

  const uploadedOn = p?.resumeUploadedAt ? new Date(p.resumeUploadedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";

  return (
    <div className="tp-backdrop" style={{ flex: 1, minHeight: "90vh" }}>
    <div className="tp-container pv-page">
      <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Profile photo file" onChange={(e) => void changePhoto(e.target.files?.[0] ?? null)} />
      <input ref={fileRef} type="file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} aria-label="Resume file" onChange={(e) => void uploadResume(e.target.files?.[0] ?? null)} />

      {/* Header */}
      <header className="pv-head">
        <div className="pv-avatar">
          <ProfilePhoto url={avatarUrl} initials={initials} size="lg" />
          <button type="button" className="pv-camera" onClick={() => photoRef.current?.click()} disabled={photoBusy} aria-label={avatarUrl ? "Change profile photo" : "Add profile photo"}>
            <Camera size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="pv-name">
          <h1>{name || "My profile"}</h1>
          {p && <button type="button" className="pv-icon-btn" onClick={openAbout} aria-label="Edit about you" aria-haspopup="dialog"><Pencil size={22} aria-hidden="true" /></button>}
        </div>
        {p?.headline && <p className="pv-sub pv-title">{p.headline}</p>}
        {p && headerPlace(p) && <p className="pv-sub">{headerPlace(p)}</p>}
        {p && <p className="pv-sub">{[formatPhone(p.phoneNumber), u?.email].filter(Boolean).join("  •  ")}</p>}
        {p && (
          <button type="button" className={`pv-visibility ${visible ? "is-on" : "is-off"}`} aria-haspopup="dialog" onClick={() => { setVisibleChoice(visible); setSettingsOpen(true); }}>
            {visible ? <Eye size={20} aria-hidden="true" /> : <EyeOff size={20} aria-hidden="true" />}
            {visible ? "Recruiters can find you" : "Recruiters can't find you"}
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      {loadError && <p role="alert" style={{ color: "#991b1b" }}>{loadError}</p>}
      {!p && !loadError && <p role="status">Loading…</p>}

      {p && (
        <>
          <div role="tablist" aria-label="Profile" className="pv-tabs">
            {TABS.map((t, i) => (
              <button
                key={t.key}
                ref={(el) => { tabRefs.current[i] = el; }}
                type="button"
                role="tab"
                id={`pv-tab-${t.key}`}
                aria-selected={tab === t.key}
                aria-controls={`pv-panel-${t.key}`}
                tabIndex={tab === t.key ? 0 : -1}
                className="pv-tab"
                onClick={() => selectTab(t.key)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div aria-live="polite" className="pv-msg">
            {message && (
              <p role={message.kind === "error" ? "alert" : "status"} style={{ margin: 0, padding: "0.6rem 0.9rem", borderRadius: 10, background: message.kind === "ok" ? "#ecfdf5" : "#fef2f2", color: message.kind === "ok" ? "#065f46" : "#991b1b" }}>
                {message.text}
              </p>
            )}
          </div>

          {/* Resume tab */}
          <div role="tabpanel" id="pv-panel-resume" aria-labelledby="pv-tab-resume" hidden={tab !== "resume"} className="pv-panel">
            <section className="pv-card" aria-labelledby="resume-heading">
              {p.resumeUrl ? (
                <>
                  <div className="pv-resume-head">
                    <div style={{ minWidth: 0 }}>
                      <h2 id="resume-heading" className="pv-file">{p.resumeOriginalName || "Resume"}</h2>
                      {uploadedOn && <p className="pv-muted">{uploadedOn}</p>}
                    </div>
                    <div className="pv-menu" ref={menuRef}>
                      <button type="button" className="pv-icon-btn" aria-label="Resume options" aria-expanded={resumeMenu} aria-controls="resume-menu" onClick={() => setResumeMenu((o) => !o)}>
                        <MoreHorizontal size={24} aria-hidden="true" />
                      </button>
                      {resumeMenu && (
                        <ul id="resume-menu" className="pv-menu-list">
                          <li><button type="button" onClick={() => { setResumeMenu(false); void openProtectedFile(p.resumeUrl!); }}>Download</button></li>
                          <li><button type="button" onClick={() => { setResumeMenu(false); fileRef.current?.click(); }}>Replace</button></li>
                        </ul>
                      )}
                    </div>
                  </div>
                  {uploading && <p role="status" className="pv-muted">Uploading…</p>}
                  {resume.isPdf ? (
                    <button type="button" className="pv-thumb-btn" onClick={() => setPreviewOpen(true)} aria-label={`Open the preview of ${p.resumeOriginalName || "your resume"}`}>
                      {resume.data ? <PdfPreview data={resume.data} label="Resume" thumbnail /> : <span className="pv-muted">{resume.data === null ? "Could not load the preview." : "Loading preview…"}</span>}
                    </button>
                  ) : (
                    <div className="pv-thumb-btn pv-thumb-empty"><FileText size={28} aria-hidden="true" /><span>Preview is available for PDF files. Use “…” to download your resume.</span></div>
                  )}
                </>
              ) : (
                <div className="pv-empty">
                  <FileText size={32} aria-hidden="true" />
                  <h2 id="resume-heading" style={{ margin: 0, fontSize: "1.15rem" }}>Add your resume</h2>
                  <p className="pv-muted" style={{ margin: 0 }}>PDF or Word file. Recruiters see it when you apply.</p>
                  <button type="button" className="tp-btn-primary" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? "Uploading…" : "Upload resume"}</button>
                </div>
              )}
            </section>

            <section className="pv-card" aria-labelledby="exp-heading">
              <div className="pf-head">
                <h2 id="exp-heading">Work experience</h2>
                {expEditing === null && (
                  <button type="button" className="pf-edit" onClick={() => editExperience("new")} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                    <Plus size={16} aria-hidden="true" /> Add experience
                  </button>
                )}
              </div>
              {expEditing === "new" && experienceForm()}
              {history.length === 0 && expEditing === null ? (
                <p className="pf-empty" style={{ margin: 0 }}>No experience added</p>
              ) : (
                <ul className="pf-exp-list">
                  {history.map((e, i) => (
                    <li key={`${e.title}-${i}`} className="pf-exp">
                      {expEditing === i ? experienceForm() : (
                        <>
                          <div style={{ minWidth: 0 }}>
                            <h3>{e.title}</h3>
                            {(e.employer || e.location) && <p className="pf-exp-meta">{[e.employer, e.location].filter(Boolean).join(" · ")}</p>}
                            {dateRange(e) && <p className="pf-exp-dates">{dateRange(e)}</p>}
                            {e.description && <p className="pf-exp-desc">{e.description}</p>}
                          </div>
                          {expEditing === null && (
                            <div className="pf-exp-actions">
                              <button type="button" className="pf-edit" onClick={() => editExperience(i)}>Edit<span className="sr-only"> {e.title}</span></button>
                              <button type="button" className="pf-edit pf-danger" onClick={() => removeExperience(i)}>Remove<span className="sr-only"> {e.title}</span></button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="pv-card" aria-labelledby="qual-heading">
              <div className="pf-head"><h2 id="qual-heading">Qualifications</h2></div>
              <dl className="pf-rows">
                {row("years", "Experience", p.yearsOfExperience ? `${p.yearsOfExperience} years` : "", ["yearsOfExperience"],
                  selectInput("yearsOfExperience", "Years of experience", YEARS_OF_EXPERIENCE_OPTIONS.map((o) => ({ value: o, label: `${o} years` }))))}
                {row("education", "Education", labelOf(EDUCATION_OPTIONS, p.educationLevel), ["educationLevel"], selectInput("educationLevel", "Education", EDUCATION_OPTIONS))}
                {row("clearance", "Clearance", labelOf(CLEARANCE_OPTIONS, p.securityClearance), ["securityClearance"], selectInput("securityClearance", "Security clearance", CLEARANCE_OPTIONS))}
                {row("skills", "Skills", (p.skills ?? []).join(", "), ["skills"], (
                  <input style={field} aria-label="Skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="AWS, Grants Management, PMP (separated by commas)" autoFocus />
                ))}
                {row("summary", "Summary", p.professionalSummary ?? "", ["professionalSummary"], (
                  <textarea style={{ ...field, minHeight: "7rem", resize: "vertical" }} aria-label="Summary" maxLength={800} value={draft.professionalSummary ?? ""} onChange={set("professionalSummary")} autoFocus />
                ))}
              </dl>
            </section>
          </div>

          {/* Preferences tab */}
          <div role="tabpanel" id="pv-panel-preferences" aria-labelledby="pv-tab-preferences" hidden={tab !== "preferences"} className="pv-panel">
            <p className="pv-banner"><Eye size={20} aria-hidden="true" /> Recruiters can see these preferences.</p>
            <div className="pv-prefs">
              {prefItem("titles", UserRound, "Job titles", titlesOf(p), ["desiredJobTitles"], (
                <div style={{ display: "grid", gap: "0.5rem" }}>
                  {(draft.desiredJobTitles ?? []).length > 0 && (
                    <ul className="pf-chips">
                      {(draft.desiredJobTitles ?? []).map((t) => (
                        <li key={t}>
                          {t}
                          <button type="button" aria-label={`Remove ${t}`} onClick={() => setDraft((d) => ({ ...d, desiredJobTitles: (d.desiredJobTitles ?? []).filter((x) => x !== t) }))}><X size={14} aria-hidden="true" /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <input style={field} aria-label="Add a job title" value={titleInput} onChange={(e) => setTitleInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTitle(); } }} placeholder="e.g. AI Developer" autoFocus />
                    <button type="button" className="tp-btn-secondary" onClick={addTitle}>Add</button>
                  </div>
                </div>
              ))}
              {prefItem("pay", Banknote, "Minimum base pay", pay ? [pay] : [], ["desiredPayMin"], (
                <div style={grid}>
                  <label style={labelStyle}>
                    Amount (USD)
                    <input style={field} inputMode="numeric" value={draft.desiredPayMin ?? ""} onChange={(e) => { const d = e.target.value.replace(/[^\d]/g, ""); setDraft((x) => ({ ...x, desiredPayMin: d ? Number(d) : null })); }} autoFocus />
                  </label>
                  <label style={labelStyle}>
                    Pay period
                    <select style={field} value={draft.desiredPayPeriod ?? "YEAR"} onChange={set("desiredPayPeriod")}>
                      {PAY_PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                </div>
              ))}
              {prefItem("commute", Car, "Commute",
                (p.desiredWorkSettings ?? []).filter((v) => v !== "REMOTE").map((v) => (v === "HYBRID" ? "Hybrid" : "On-site")), ["desiredWorkSettings"], (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1.1rem" }}>{settingToggle("IN_PERSON", "On-site")}{settingToggle("HYBRID", "Hybrid")}</div>
              ))}
              {prefItem("remote", House, "Remote", (p.desiredWorkSettings ?? []).includes("REMOTE") ? ["Remote"] : [], ["desiredWorkSettings"], (
                <div>{settingToggle("REMOTE", "Open to remote work")}</div>
              ))}
              {prefItem("jobTypes", Briefcase, "Job types", (p.desiredJobTypes ?? []).map((v) => labelOf(JOB_TYPE_OPTIONS, v) || v), ["desiredJobTypes"], checkboxGroup("desiredJobTypes", "Job types", JOB_TYPE_OPTIONS))}
              {prefItem("schedule", Clock, "Work schedule", (p.workSchedules ?? []).map((v) => labelOf(WORK_SCHEDULE_OPTIONS, v) || v), ["workSchedules"], checkboxGroup("workSchedules", "Work schedule", WORK_SCHEDULE_OPTIONS))}
              {prefItem("areas", LayoutGrid, "Work areas", (p.workAreas ?? []).map(departmentLabel), ["workAreas"], checkboxGroup("workAreas", "Work areas", JOB_DEPARTMENTS))}
              {prefItem("relocation", MapPin, "Relocation", p.willingToRelocate ? ["Willing to relocate"] : [], ["willingToRelocate"], (
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                  <input type="checkbox" checked={draft.willingToRelocate === true} onChange={(e) => setDraft((d) => ({ ...d, willingToRelocate: e.target.checked }))} autoFocus />
                  Willing to relocate
                </label>
              ))}
              <section className="pv-pref" aria-labelledby="pref-availability">
                <div className="pv-pref-head">
                  <CalendarDays size={18} aria-hidden="true" />
                  <h3 id="pref-availability">Availability</h3>
                </div>
                <div className="pv-pref-box pv-available">
                  <div>
                    <p className="pv-available-title">I&apos;m available to start immediately</p>
                    <p className="pv-muted" style={{ margin: 0 }}>Let recruiters know that you can begin working right away.</p>
                  </div>
                  <Switch label="I'm available to start immediately" checked={p.availability === "IMMEDIATELY"}
                    onChange={(v) => void saveNow({ availability: v ? "IMMEDIATELY" : null }, { availability: p.availability ?? null })} />
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      {/* About you */}
      <Dialog open={aboutOpen} onClose={() => setAboutOpen(false)} title="About you">
        {about && (
          <form onSubmit={saveAbout} className="pv-about" noValidate={false}>
            <section className="pv-about-part" aria-labelledby="about-photo">
              <div className="pv-about-head">
                <h3 id="about-photo">Profile photo</h3>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                <ProfilePhoto url={avatarUrl} initials={initials} size="sm" />
                <button type="button" className="pf-edit" onClick={() => photoRef.current?.click()} disabled={photoBusy}>{photoBusy ? "Saving…" : avatarUrl ? "Change photo" : "Add photo"}</button>
                {avatarUrl && !photoBusy && <button type="button" className="pf-edit pf-danger" onClick={() => void changePhoto(null, true)}>Remove photo</button>}
              </div>
            </section>

            <section className="pv-about-part" aria-labelledby="about-contact">
              <div className="pv-about-title">
                <h3 id="about-contact">Contact information</h3>
                <p className="pv-required-note">Fields marked with (<span className="pv-req" aria-hidden="true">*</span>) are required.</p>
              </div>
              <label style={labelStyle}><span>First name <span className="pv-req" aria-hidden="true">*</span></span><input style={field} required autoComplete="given-name" value={about.firstName} onChange={(e) => setAbout({ ...about, firstName: e.target.value })} /></label>
              <label style={labelStyle}><span>Last name <span className="pv-req" aria-hidden="true">*</span></span><input style={field} required autoComplete="family-name" value={about.lastName} onChange={(e) => setAbout({ ...about, lastName: e.target.value })} /></label>
              <label style={labelStyle}>Title<input style={field} value={about.headline} onChange={(e) => setAbout({ ...about, headline: e.target.value })} placeholder="e.g. Senior Grants Analyst" /></label>
              <div style={labelStyle}>
                <span id="about-phone">Phone</span>
                <div className="pv-phone">
                  <select style={field} aria-label="Country code" value={about.dial} onChange={(e) => setAbout({ ...about, dial: e.target.value, phone: formatAsYouType(about.phone, e.target.value) })}>
                    {COUNTRY_DIAL_CODES.map((c) => <option key={c.iso2} value={c.iso2}>{c.iso2} {c.dialCode}</option>)}
                  </select>
                  <input style={field} type="tel" autoComplete="tel-national" aria-labelledby="about-phone" value={about.phone} onChange={(e) => setAbout({ ...about, phone: formatAsYouType(e.target.value, about.dial, about.phone) })} placeholder={about.dial === "US" || about.dial === "CA" ? "(555) 123-4567" : undefined} />
                </div>
              </div>
              <button type="button" className={`pv-toggle-chip${about.phoneVisible ? " is-on" : ""}`} aria-pressed={about.phoneVisible} onClick={() => setAbout({ ...about, phoneVisible: !about.phoneVisible })}>
                Show my number to recruiters
              </button>
              <p className="pv-fine">When this is on, TriMerge recruiters can see your number and call or text you about jobs you applied to. Use a number that is yours.</p>
              <label style={labelStyle}>LinkedIn<input style={field} type="url" value={about.linkedinUrl} onChange={(e) => setAbout({ ...about, linkedinUrl: e.target.value })} placeholder="https://www.linkedin.com/in/your-name" /></label>
              <label style={labelStyle}>Website<input style={field} type="url" value={about.portfolioUrl} onChange={(e) => setAbout({ ...about, portfolioUrl: e.target.value })} placeholder="https://your-site.com" /></label>
            </section>

            <section className="pv-about-part" aria-labelledby="about-location">
              <h3 id="about-location">Location</h3>
              <label style={labelStyle}>
                <span>Country <span className="pv-req" aria-hidden="true">*</span></span>
                <select style={field} required value={about.country} onChange={(e) => setAbout({ ...about, country: e.target.value })}>
                  {COUNTRY_DIAL_CODES.map((c) => <option key={c.iso2} value={c.iso2}>{c.label}</option>)}
                </select>
              </label>
              <label style={labelStyle}>
                <span>Location <span className="pv-req" aria-hidden="true">*</span></span>
                <span className="pv-muted" style={{ fontWeight: 400, fontSize: "0.88rem" }}>City and state. Recruiters won&apos;t see your street address or ZIP code.</span>
                <input style={field} required autoComplete="address-level2" value={about.place} onChange={(e) => setAbout({ ...about, place: e.target.value })} placeholder="e.g. Miami, FL" />
              </label>
            </section>

            <section className="pv-about-part" aria-labelledby="about-auth">
              <div className="pv-about-head">
                <h3 id="about-auth">Work authorization</h3>
                {!about.showWorkAuth && (
                  <button type="button" className="pv-icon-btn" aria-label="Add work authorization" onClick={() => setAbout({ ...about, showWorkAuth: true })}><Plus size={22} aria-hidden="true" /></button>
                )}
              </div>
              {about.showWorkAuth ? (
                <div style={grid}>
                  <label style={labelStyle}>
                    Authorized to work in the US
                    <select style={field} value={yesNo(about.workAuthorized)} onChange={(e) => setAbout({ ...about, workAuthorized: e.target.value === "Yes" ? true : e.target.value === "No" ? false : null })}>
                      <option value="">Select</option><option>Yes</option><option>No</option>
                    </select>
                  </label>
                  <label style={labelStyle}>
                    Needs visa sponsorship
                    <select style={field} value={yesNo(about.requiresSponsorship)} onChange={(e) => setAbout({ ...about, requiresSponsorship: e.target.value === "Yes" ? true : e.target.value === "No" ? false : null })}>
                      <option value="">Select</option><option>Yes</option><option>No</option>
                    </select>
                  </label>
                </div>
              ) : (
                <p className="pv-muted" style={{ margin: 0 }}>No work authorization saved.</p>
              )}
            </section>

            {aboutError && <p role="alert" style={{ margin: 0, color: "#991b1b" }}>{aboutError}</p>}
            <button type="submit" className="tp-btn-primary pv-save" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          </form>
        )}
      </Dialog>

      {/* Profile settings */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Profile settings">
        <form onSubmit={(e) => void saveVisibility(e)} className="pv-settings">
          <fieldset style={{ border: "none", padding: 0, margin: 0, display: "grid", gap: "0.9rem" }}>
            <legend className="sr-only">Who can find your profile</legend>
            <label className={`pv-choice${visibleChoice ? " is-checked" : ""}`}>
              <input type="radio" name="visibility" checked={visibleChoice} onChange={() => setVisibleChoice(true)} />
              <span>
                <span className="pv-choice-title"><Eye size={20} aria-hidden="true" /> Recruiters can find you</span>
                <span className="pv-choice-text">Your profile can appear when TriMerge recruiters search for candidates, and they can contact you.</span>
              </span>
            </label>
            <label className={`pv-choice${!visibleChoice ? " is-checked" : ""}`}>
              <input type="radio" name="visibility" checked={!visibleChoice} onChange={() => setVisibleChoice(false)} />
              <span>
                <span className="pv-choice-title"><EyeOff size={20} aria-hidden="true" /> Recruiters can&apos;t find you</span>
                <span className="pv-choice-text">Only recruiters for the jobs you apply to can see your profile and contact you.</span>
              </span>
            </label>
          </fieldset>
          <Link href="/privacy-policy" className="pv-link">Privacy policy</Link>
          <Link href="/settings" className="pv-settings-row">
            <span>
              <span className="pv-choice-title">Password and account</span>
              <span className="pv-choice-text">Change your password or delete your account.</span>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
          <button type="submit" className="tp-btn-primary pv-save">Save</button>
        </form>
      </Dialog>

      {/* Full resume preview */}
      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} title={p?.resumeOriginalName || "Resume"} wide>
        {resume.data && <PdfPreview data={resume.data} label="Resume preview" />}
      </Dialog>
    </div>
    </div>
  );
}
