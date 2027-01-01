"use client";

// Indeed-style candidate onboarding: resume first (it pre-fills the rest), then contact and location,
// job preferences, experience and skills, and a review. Each "Continue" saves the step
// (PUT /api/v1/onboarding/candidate), so a candidate who leaves comes back where they stopped.
// See docs/candidate-onboarding.md.
// Author: Ryan Naidji
import { formatAsYouType, formatPhone, toE164 } from "@/app/util/phone";
import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileText, FileUp, Pencil, X } from "lucide-react";
import { authFetch } from "@/app/util/session";
import { COUNTRY_DIAL_CODES, US_STATES, YEARS_OF_EXPERIENCE_OPTIONS } from "./step-one/constants";
import {
  AVAILABILITY_OPTIONS, CLEARANCE_OPTIONS, EDUCATION_OPTIONS, JOB_TYPE_OPTIONS, ONBOARDING_STEPS, PAY_PERIOD_OPTIONS,
  WORK_SETTING_OPTIONS, labelOf,
} from "./onboardingOptions";

type Form = {
  dialIso2: string;
  phoneDigits: string;
  country: string;
  city: string;
  state: string;
  postalCode: string;
  willingToRelocate: boolean;
  jobTitleOrDesiredRole: string;
  desiredJobTypes: string[];
  desiredWorkSettings: string[];
  desiredPay: string;
  desiredPayPeriod: string;
  availability: string;
  workAuthorized: boolean | null;
  requiresSponsorship: boolean | null;
  securityClearance: string;
  recentJobTitle: string;
  recentEmployer: string;
  yearsOfExperience: string;
  educationLevel: string;
  skills: string[];
  professionalSummary: string;
  linkedinUrl: string;
};

type Profile = Partial<Omit<Form, "dialIso2" | "phoneDigits" | "desiredPay">> & {
  phoneNumber?: string | null;
  desiredPayMin?: number | null;
  resumeOriginalName?: string | null;
  resumeUrl?: string | null;
};

type Suggestions = {
  phoneNumber?: string; linkedinUrl?: string; jobTitleOrDesiredRole?: string; yearsOfExperience?: string;
  skills?: string[]; professionalSummary?: string; city?: string; state?: string; postalCode?: string;
};

const EMPTY: Form = {
  dialIso2: "US", phoneDigits: "", country: "US", city: "", state: "", postalCode: "", willingToRelocate: false,
  jobTitleOrDesiredRole: "", desiredJobTypes: [], desiredWorkSettings: [], desiredPay: "", desiredPayPeriod: "YEAR",
  availability: "", workAuthorized: null, requiresSponsorship: null, securityClearance: "", recentJobTitle: "",
  recentEmployer: "", yearsOfExperience: "", educationLevel: "", skills: [], professionalSummary: "", linkedinUrl: "",
};

const LAST_STEP = ONBOARDING_STEPS.length;
const COUNTRIES = [...COUNTRY_DIAL_CODES].sort((a, b) => (a.iso2 === "US" ? -1 : b.iso2 === "US" ? 1 : a.label.localeCompare(b.label)));

// Map a number of years to the ranges offered in the form
function toExperienceOption(years?: string): string {
  const n = Number(years);
  if (!years || Number.isNaN(n)) return (YEARS_OF_EXPERIENCE_OPTIONS as readonly string[]).includes(years ?? "") ? years! : "";
  if (n <= 2) return "0-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  if (n <= 15) return "9-15";
  return "16 and up";
}

// "+15125550100" -> dial code country and local digits (longest dial code wins; +1 stays US)
function splitPhone(phone?: string | null): { dialIso2: string; phoneDigits: string } {
  const value = (phone ?? "").replace(/[^\d+]/g, "");
  if (!value.startsWith("+")) return { dialIso2: "US", phoneDigits: value.replace(/\D/g, "") };
  const match = [...COUNTRY_DIAL_CODES].sort((a, b) => b.dialCode.length - a.dialCode.length).find((c) => value.startsWith(c.dialCode));
  if (!match) return { dialIso2: "US", phoneDigits: value.replace(/\D/g, "") };
  const dialIso2 = match.dialCode === "+1" ? "US" : match.iso2;
  return { dialIso2, phoneDigits: formatAsYouType(value.slice(match.dialCode.length), dialIso2) };
}

function profileToForm(p: Profile): Form {
  return {
    ...EMPTY,
    ...splitPhone(p.phoneNumber),
    country: p.country || "US",
    city: p.city ?? "",
    state: p.state ?? "",
    postalCode: p.postalCode ?? "",
    willingToRelocate: p.willingToRelocate ?? false,
    jobTitleOrDesiredRole: p.jobTitleOrDesiredRole ?? "",
    desiredJobTypes: p.desiredJobTypes ?? [],
    desiredWorkSettings: p.desiredWorkSettings ?? [],
    desiredPay: p.desiredPayMin != null ? String(p.desiredPayMin) : "",
    desiredPayPeriod: p.desiredPayPeriod || "YEAR",
    availability: p.availability ?? "",
    workAuthorized: p.workAuthorized ?? null,
    requiresSponsorship: p.requiresSponsorship ?? null,
    securityClearance: p.securityClearance ?? "",
    recentJobTitle: p.recentJobTitle ?? "",
    recentEmployer: p.recentEmployer ?? "",
    yearsOfExperience: toExperienceOption(p.yearsOfExperience ?? ""),
    educationLevel: p.educationLevel ?? "",
    skills: p.skills ?? [],
    professionalSummary: p.professionalSummary ?? "",
    linkedinUrl: p.linkedinUrl ?? "",
  };
}

// ── Small presentational pieces ─────────────────────────────────────────────
const input: React.CSSProperties = {
  width: "100%", minWidth: 0, boxSizing: "border-box", padding: "0.8rem 0.95rem", borderRadius: 12,
  border: "1px solid #cbd5e1", background: "#fff", fontSize: "1rem", color: "var(--tp-ink)",
};
const labelText: React.CSSProperties = { fontWeight: 700, color: "var(--tp-ink)", fontSize: "0.95rem" };
const hint: React.CSSProperties = { color: "var(--tp-muted)", fontSize: "0.85rem", margin: 0 };
const errorText: React.CSSProperties = { color: "#b91c1c", fontWeight: 600, fontSize: "0.88rem" };
const grid2: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(13rem, 100%), 1fr))", gap: "1rem" };

function Field({ label, required, error, hintText, children }: { label: string; required?: boolean; error?: string; hintText?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "grid", gap: "0.4rem", minWidth: 0 }}>
      <span style={labelText}>{label}{required && <span style={{ color: "#b91c1c" }}> *</span>}</span>
      {children}
      {hintText && <span style={hint}>{hintText}</span>}
      {error && <span style={errorText}>{error}</span>}
    </label>
  );
}

function Chips({ legend, options, selected, onToggle, single }: {
  legend: string; options: readonly { value: string; label: string }[]; selected: string[]; onToggle: (value: string) => void; single?: boolean;
}) {
  return (
    <fieldset style={{ border: "none", padding: 0, margin: 0, display: "grid", gap: "0.5rem", minWidth: 0 }}>
      <legend style={{ ...labelText, padding: 0, marginBottom: "0.5rem" }}>{legend}</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }} role={single ? "radiogroup" : "group"} aria-label={legend}>
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              role={single ? "radio" : undefined}
              aria-checked={single ? on : undefined}
              aria-pressed={single ? undefined : on}
              onClick={() => onToggle(o.value)}
              style={{
                display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.55rem 0.95rem", borderRadius: 999,
                border: on ? "1.5px solid var(--tp-primary)" : "1px solid #cbd5e1", background: on ? "rgba(27,63,139,0.08)" : "#fff",
                color: on ? "var(--tp-primary)" : "var(--tp-ink)", fontWeight: on ? 700 : 500, cursor: "pointer", fontSize: "0.95rem",
              }}
            >
              {on && <Check size={14} aria-hidden />}
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function YesNo({ legend, value, onChange }: { legend: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <Chips
      legend={legend}
      single
      options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]}
      selected={value === null ? [] : [value ? "yes" : "no"]}
      onToggle={(v) => onChange(v === "yes")}
    />
  );
}

// ── Wizard ──────────────────────────────────────────────────────────────────
export default function CandidateOnboarding() {
  const router = useRouter();
  const [step, setStep] = React.useState(0); // 0 = loading
  const [form, setForm] = React.useState<Form>(EMPTY);
  const [resumeName, setResumeName] = React.useState<string | null>(null);
  const [resumeSkillSuggestions, setResumeSkillSuggestions] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [dragOver, setDragOver] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [skillDraft, setSkillDraft] = React.useState("");
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toggleIn = (key: "desiredJobTypes" | "desiredWorkSettings", value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));

  // Load the saved profile and the step to resume at
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statusRes, profileRes] = await Promise.all([
          authFetch("/api/v1/onboarding/status"),
          authFetch("/api/v1/candidates/me"),
        ]);
        const status = await statusRes.json().catch(() => ({}));
        if (cancelled) return;
        if (status?.user?.onboardingCompleted) {
          router.replace("/profile");
          return;
        }
        if (profileRes.ok) {
          const data = await profileRes.json();
          const p = (data.profile ?? {}) as Profile;
          setForm(profileToForm(p));
          setResumeName(p.resumeUrl ? p.resumeOriginalName || "Your resume" : null);
        }
        const saved = Number(status?.user?.onboardingStep) || 1;
        setStep(Math.min(Math.max(saved, 1), LAST_STEP));
      } catch {
        if (!cancelled) setStep(1);
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  // Move focus to the new step's heading for keyboard and screen reader users
  React.useEffect(() => {
    if (step > 0) headingRef.current?.focus();
  }, [step]);

  // ── Resume upload with pre-fill ──
  async function uploadResume(file: File | null) {
    if (!file) return;
    setError(null);
    setNotice(null);
    if (!/\.(pdf|docx?)$/i.test(file.name)) { setError("Please choose a PDF, DOC or DOCX file."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Your resume must be 5 MB or smaller."); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("resume", file);
      const res = await authFetch("/api/v1/resumes/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "We could not upload your resume.");
      setResumeName(data.resume?.originalName || file.name);

      const s = (data.suggestions ?? null) as Suggestions | null;
      if (!s) {
        setNotice("Resume uploaded.");
        return;
      }
      // Only empty fields are filled; step 1 has no other inputs, so `form` is current here
      const filled: string[] = [];
      const f = form;
      const next = { ...f };
      {
        if (s.phoneNumber && !f.phoneDigits) { Object.assign(next, splitPhone(s.phoneNumber.startsWith("+") ? s.phoneNumber : `+1${s.phoneNumber.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")}`)); filled.push("phone"); }
        if (s.city && !f.city) { next.city = s.city; next.state = s.state ?? f.state; next.postalCode = s.postalCode ?? f.postalCode; next.country = "US"; filled.push("location"); }
        if (s.jobTitleOrDesiredRole && !f.jobTitleOrDesiredRole) { next.jobTitleOrDesiredRole = s.jobTitleOrDesiredRole; next.recentJobTitle = f.recentJobTitle || s.jobTitleOrDesiredRole; filled.push("job title"); }
        const exp = toExperienceOption(s.yearsOfExperience);
        if (exp && !f.yearsOfExperience) { next.yearsOfExperience = exp; filled.push("experience"); }
        if (s.linkedinUrl && !f.linkedinUrl) { next.linkedinUrl = s.linkedinUrl; filled.push("LinkedIn"); }
        if (s.skills?.length && f.skills.length === 0) { next.skills = s.skills.slice(0, 20); filled.push("skills"); }
        if (s.professionalSummary && !f.professionalSummary) { next.professionalSummary = s.professionalSummary; filled.push("summary"); }
      }
      setForm(next);
      setResumeSkillSuggestions(s.skills ?? []);
      setNotice(filled.length
        ? `Resume uploaded. We pre-filled your ${filled.join(", ")}.`
        : "Resume uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not upload your resume.");
    } finally {
      setUploading(false);
    }
  }

  // ── Validation and payload per step ──
  function validate(current: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (current === 2) {
      if (!form.city.trim()) e.city = "Enter your city.";
      if (form.country === "US" && !form.state) e.state = "Select your state.";
      if (form.phoneDigits.trim() && !toE164(form.phoneDigits, form.dialIso2)) e.phone = "Enter a valid phone number for the selected country code.";
    }
    if (current === 3) {
      if (!form.jobTitleOrDesiredRole.trim()) e.jobTitleOrDesiredRole = "Tell us what job you are looking for.";
      if (form.desiredPay && !(Number(form.desiredPay) >= 0)) e.desiredPay = "Enter an amount, digits only.";
    }
    if (current === 4) {
      if (form.linkedinUrl.trim()) {
        try { new URL(form.linkedinUrl.trim()); } catch { e.linkedinUrl = "Enter a full URL, starting with https://"; }
      }
      if (form.professionalSummary.length > 800) e.professionalSummary = "Keep your summary under 800 characters.";
    }
    return e;
  }

  function payloadFor(current: number): Record<string, unknown> {
    // Stored as "+15125550100" (validated in validate() above)
    const phone = form.phoneDigits.trim() ? toE164(form.phoneDigits, form.dialIso2) ?? "" : "";
    switch (current) {
      case 2:
        return {
          phoneNumber: phone,
          country: form.country,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          willingToRelocate: form.willingToRelocate,
        };
      case 3:
        return {
          jobTitleOrDesiredRole: form.jobTitleOrDesiredRole,
          desiredJobTypes: form.desiredJobTypes,
          desiredWorkSettings: form.desiredWorkSettings,
          desiredPayMin: form.desiredPay ? Math.round(Number(form.desiredPay)) : null,
          desiredPayPeriod: form.desiredPay ? form.desiredPayPeriod : "",
          availability: form.availability,
          workAuthorized: form.workAuthorized,
          requiresSponsorship: form.requiresSponsorship,
          securityClearance: form.securityClearance,
        };
      case 4:
        return {
          recentJobTitle: form.recentJobTitle,
          recentEmployer: form.recentEmployer,
          yearsOfExperience: form.yearsOfExperience,
          educationLevel: form.educationLevel,
          skills: form.skills,
          professionalSummary: form.professionalSummary,
          linkedinUrl: form.linkedinUrl.trim(),
        };
      default:
        return {};
    }
  }

  async function saveStep(current: number): Promise<boolean> {
    const errors = validate(current);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError("Please fix the highlighted fields.");
      return false;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch("/api/v1/onboarding/candidate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: current, ...payloadFor(current) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const details = data?.errors ? Object.keys(data.errors).join(", ") : "";
        throw new Error(details ? `Please check: ${details}.` : data?.message || "We could not save this step.");
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not save this step.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    if (!(await saveStep(step))) return;
    setNotice(null);
    setStep((s) => Math.min(s + 1, LAST_STEP));
  }

  function back() {
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setStep((s) => Math.max(s - 1, 1));
  }

  async function finishLater() {
    if (step > 1 && step < LAST_STEP && !(await saveStep(step))) return;
    router.push("/browse-jobs");
  }

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch("/api/v1/onboarding/candidate/complete", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "We could not finish your profile.");
      try {
        const user = JSON.parse(localStorage.getItem("tm_user") || "{}");
        localStorage.setItem("tm_user", JSON.stringify({ ...user, onboardingCompleted: true, onboardingStep: LAST_STEP }));
      } catch { /* storage unavailable */ }
      router.replace("/browse-jobs");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not finish your profile.");
    } finally {
      setSaving(false);
    }
  }

  function addSkill(raw: string) {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    setForm((f) => {
      const lower = new Set(f.skills.map((s) => s.toLowerCase()));
      const added = parts.filter((p) => !lower.has(p.toLowerCase()) && p.length <= 60);
      return { ...f, skills: [...f.skills, ...added].slice(0, 50) };
    });
    setSkillDraft("");
  }

  if (step === 0) {
    return <div className="tp-container" style={{ padding: "4rem 0", textAlign: "center" }}><p role="status">Loading your profile…</p></div>;
  }

  const percent = Math.round(((step - 1) / (LAST_STEP - 1)) * 100);
  const isUS = form.country === "US";
  const unusedResumeSkills = resumeSkillSuggestions.filter((s) => !form.skills.some((k) => k.toLowerCase() === s.toLowerCase()));

  return (
    <section style={{ padding: "2rem 0 5rem" }}>
      <div className="tp-container" style={{ maxWidth: "46rem", display: "grid", gap: "1.25rem" }}>
        {/* Progress */}
        <div style={{ display: "grid", gap: "0.6rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1rem", flexWrap: "wrap" }}>
            <span style={{ color: "var(--tp-muted)", fontSize: "0.9rem" }}>Step {step} of {LAST_STEP}</span>
          </div>
          <div role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ height: 8, borderRadius: 999, background: "rgba(11,31,68,0.1)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(percent, 4)}%`, height: "100%", background: "linear-gradient(90deg, var(--tp-primary), #3b6fd8)", transition: "width 0.3s ease" }} />
          </div>
          <ol style={{ display: "flex", gap: "0.35rem", listStyle: "none", padding: 0, margin: 0, flexWrap: "wrap" }} aria-label="Steps">
            {ONBOARDING_STEPS.map((s, i) => (
              <li key={s.key} aria-current={i + 1 === step ? "step" : undefined} style={{ fontSize: "0.78rem", fontWeight: i + 1 === step ? 800 : 500, color: i + 1 <= step ? "var(--tp-primary)" : "var(--tp-muted)" }}>
                {i > 0 && <span aria-hidden style={{ margin: "0 0.35rem", color: "#cbd5e1" }}>›</span>}
                {s.title}
              </li>
            ))}
          </ol>
        </div>

        <div className="tp-card" style={{ padding: "clamp(1.25rem, 4vw, 2rem)", display: "grid", gap: "1.25rem", minWidth: 0 }}>
          {/* ── Step 1: resume ── */}
          {step === 1 && (
            <>
              <header>
                <h1 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.03em", outline: "none" }}>Add your resume</h1>
                <p className="tp-lead" style={{ margin: "0.5rem 0 0" }}>We use it to fill in your profile.</p>
              </header>

              <input id="resume-file" type="file" accept=".pdf,.doc,.docx" style={{ display: "none" }} onChange={(e) => { void uploadResume(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              <label
                htmlFor="resume-file"
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); void uploadResume(e.dataTransfer.files?.[0] ?? null); }}
                style={{
                  display: "grid", placeItems: "center", gap: "0.6rem", textAlign: "center", padding: "2rem 1rem", borderRadius: 18, cursor: uploading ? "wait" : "pointer",
                  border: `2px dashed ${dragOver ? "var(--tp-primary)" : "rgba(27,63,139,0.35)"}`, background: dragOver ? "rgba(27,63,139,0.08)" : "rgba(27,63,139,0.03)",
                }}
              >
                <span style={{ width: 52, height: 52, borderRadius: 16, display: "grid", placeItems: "center", background: "rgba(27,63,139,0.1)", color: "var(--tp-primary)" }}>
                  {resumeName ? <FileText size={22} /> : <FileUp size={22} />}
                </span>
                {uploading ? (
                  <strong role="status">Uploading and reading your resume…</strong>
                ) : resumeName ? (
                  <>
                    <strong style={{ color: "var(--tp-ink)", wordBreak: "break-all" }}>{resumeName}</strong>
                    <span style={{ color: "var(--tp-primary)", fontWeight: 700 }}>Replace file</span>
                  </>
                ) : (
                  <>
                    <strong style={{ color: "var(--tp-ink)", fontSize: "1.05rem" }}>Upload your resume</strong>
                    <span style={{ color: "var(--tp-muted)" }}>Drag and drop or click</span>
                  </>
                )}
                <span style={hint}>PDF, DOC or DOCX, up to 5 MB</span>
              </label>

              {notice && <p role="status" style={{ margin: 0, padding: "0.8rem 1rem", borderRadius: 12, background: "#ecfdf5", color: "#065f46" }}>{notice}</p>}
            </>
          )}

          {/* ── Step 2: contact and location ── */}
          {step === 2 && (
            <>
              <header>
                <h1 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.03em", outline: "none" }}>Where are you located?</h1>
              </header>

              <div style={grid2}>
                <Field label="Country" required>
                  <select style={input} value={form.country} autoComplete="country" onChange={(e) => { set("country", e.target.value); set("state", ""); }}>
                    {COUNTRIES.map((c) => <option key={c.iso2} value={c.iso2}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="City" required error={fieldErrors.city}>
                  <input style={input} value={form.city} autoComplete="address-level2" onChange={(e) => set("city", e.target.value)} placeholder="e.g. Austin" aria-invalid={!!fieldErrors.city} />
                </Field>
                <Field label={isUS ? "State" : "State / region"} required={isUS} error={fieldErrors.state}>
                  {isUS ? (
                    <select style={input} value={form.state} autoComplete="address-level1" onChange={(e) => set("state", e.target.value)} aria-invalid={!!fieldErrors.state}>
                      <option value="">Select a state</option>
                      {US_STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                    </select>
                  ) : (
                    <input style={input} value={form.state} autoComplete="address-level1" onChange={(e) => set("state", e.target.value)} />
                  )}
                </Field>
                <Field label={isUS ? "ZIP code" : "Postal code"}>
                  <input style={input} value={form.postalCode} autoComplete="postal-code" inputMode={isUS ? "numeric" : "text"} onChange={(e) => set("postalCode", e.target.value)} />
                </Field>
              </div>

              <label style={{ display: "flex", gap: "0.6rem", alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={form.willingToRelocate} onChange={(e) => set("willingToRelocate", e.target.checked)} style={{ width: 20, height: 20 }} />
                <span>Willing to relocate</span>
              </label>

              <Field label="Phone number" error={fieldErrors.phone}>
                <div style={{ display: "flex", gap: "0.5rem", minWidth: 0 }}>
                  <select style={{ ...input, width: "auto", flex: "0 0 auto" }} value={form.dialIso2} onChange={(e) => { set("dialIso2", e.target.value); set("phoneDigits", formatAsYouType(form.phoneDigits, e.target.value)); }} aria-label="Country calling code">
                    {COUNTRY_DIAL_CODES.map((c) => <option key={c.iso2} value={c.iso2}>{c.iso2} {c.dialCode}</option>)}
                  </select>
                  <input style={input} type="tel" autoComplete="tel-national" value={form.phoneDigits} onChange={(e) => set("phoneDigits", formatAsYouType(e.target.value, form.dialIso2, form.phoneDigits))} placeholder="(512) 555-0100" aria-invalid={!!fieldErrors.phone} />
                </div>
              </Field>
            </>
          )}

          {/* ── Step 3: job preferences ── */}
          {step === 3 && (
            <>
              <header>
                <h1 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.03em", outline: "none" }}>What are you looking for?</h1>
              </header>

              <Field label="Desired job title" required error={fieldErrors.jobTitleOrDesiredRole}>
                <input style={input} value={form.jobTitleOrDesiredRole} onChange={(e) => set("jobTitleOrDesiredRole", e.target.value)} placeholder="e.g. Cloud Engineer, Staff Accountant" aria-invalid={!!fieldErrors.jobTitleOrDesiredRole} />
              </Field>

              <Chips legend="Job types" options={JOB_TYPE_OPTIONS} selected={form.desiredJobTypes} onToggle={(v) => toggleIn("desiredJobTypes", v)} />
              <Chips legend="Work setting" options={WORK_SETTING_OPTIONS} selected={form.desiredWorkSettings} onToggle={(v) => toggleIn("desiredWorkSettings", v)} />

              <Field label="Minimum pay" error={fieldErrors.desiredPay}>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ position: "relative", flex: "1 1 10rem", minWidth: 0 }}>
                    <span aria-hidden style={{ position: "absolute", left: "0.95rem", top: "50%", transform: "translateY(-50%)", color: "var(--tp-muted)" }}>$</span>
                    <input style={{ ...input, paddingLeft: "1.8rem" }} inputMode="numeric" value={form.desiredPay} onChange={(e) => set("desiredPay", e.target.value.replace(/[^\d]/g, ""))} placeholder="75000" aria-label="Minimum pay amount" />
                  </div>
                  <select style={{ ...input, width: "auto", flex: "0 0 auto" }} value={form.desiredPayPeriod} onChange={(e) => set("desiredPayPeriod", e.target.value)} aria-label="Pay period">
                    {PAY_PERIOD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </Field>

              <Chips legend="When can you start?" single options={AVAILABILITY_OPTIONS} selected={form.availability ? [form.availability] : []} onToggle={(v) => set("availability", form.availability === v ? "" : v)} />

              <div style={grid2}>
                <YesNo legend="Authorized to work in the US?" value={form.workAuthorized} onChange={(v) => set("workAuthorized", v)} />
                <YesNo legend="Need visa sponsorship?" value={form.requiresSponsorship} onChange={(v) => set("requiresSponsorship", v)} />
              </div>

              <Field label="Security clearance">
                <select style={input} value={form.securityClearance} onChange={(e) => set("securityClearance", e.target.value)}>
                  <option value="">None / not specified</option>
                  {CLEARANCE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
            </>
          )}

          {/* ── Step 4: experience and skills ── */}
          {step === 4 && (
            <>
              <header>
                <h1 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.03em", outline: "none" }}>Your experience</h1>
              </header>

              <div style={grid2}>
                <Field label="Most recent job title">
                  <input style={input} value={form.recentJobTitle} onChange={(e) => set("recentJobTitle", e.target.value)} placeholder="e.g. Systems Administrator" />
                </Field>
                <Field label="Most recent employer">
                  <input style={input} value={form.recentEmployer} autoComplete="organization" onChange={(e) => set("recentEmployer", e.target.value)} />
                </Field>
                <Field label="Years of experience">
                  <select style={input} value={form.yearsOfExperience} onChange={(e) => set("yearsOfExperience", e.target.value)}>
                    <option value="">Select</option>
                    {YEARS_OF_EXPERIENCE_OPTIONS.map((o) => <option key={o} value={o}>{o} years</option>)}
                  </select>
                </Field>
                <Field label="Highest level of education">
                  <select style={input} value={form.educationLevel} onChange={(e) => set("educationLevel", e.target.value)}>
                    <option value="">Select</option>
                    {EDUCATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </Field>
              </div>

              <div style={{ display: "grid", gap: "0.5rem" }}>
                <label htmlFor="skill-input" style={labelText}>Skills</label>
                {form.skills.length > 0 && (
                  <ul style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", listStyle: "none", padding: 0, margin: 0 }} aria-label="Your skills">
                    {form.skills.map((s) => (
                      <li key={s} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", padding: "0.35rem 0.4rem 0.35rem 0.8rem", borderRadius: 999, background: "rgba(27,63,139,0.08)", color: "var(--tp-primary)", fontWeight: 600 }}>
                        {s}
                        <button type="button" onClick={() => set("skills", form.skills.filter((k) => k !== s))} aria-label={`Remove ${s}`} style={{ display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: 999, border: "none", background: "transparent", color: "inherit", cursor: "pointer" }}>
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <input
                    id="skill-input"
                    style={input}
                    value={skillDraft}
                    onChange={(e) => setSkillDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addSkill(skillDraft); } }}
                    placeholder="Type a skill and press Enter"
                  />
                  <button type="button" className="tp-btn-secondary" onClick={() => addSkill(skillDraft)} disabled={!skillDraft.trim()}>Add</button>
                </div>
                {unusedResumeSkills.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", alignItems: "center" }}>
                    <span style={hint}>From your resume:</span>
                    {unusedResumeSkills.slice(0, 12).map((s) => (
                      <button key={s} type="button" onClick={() => addSkill(s)} style={{ padding: "0.3rem 0.7rem", borderRadius: 999, border: "1px dashed #94a3b8", background: "#fff", cursor: "pointer", fontSize: "0.85rem" }}>
                        + {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Field label="Professional summary" error={fieldErrors.professionalSummary} hintText={`${form.professionalSummary.length}/800 characters`}>
                <textarea style={{ ...input, minHeight: "8rem", resize: "vertical" }} maxLength={800} value={form.professionalSummary} onChange={(e) => set("professionalSummary", e.target.value)} placeholder="" />
              </Field>

              <Field label="LinkedIn profile" error={fieldErrors.linkedinUrl}>
                <input style={input} type="url" value={form.linkedinUrl} onChange={(e) => set("linkedinUrl", e.target.value)} placeholder="https://www.linkedin.com/in/your-name" aria-invalid={!!fieldErrors.linkedinUrl} />
              </Field>
            </>
          )}

          {/* ── Step 5: review ── */}
          {step === 5 && (
            <>
              <header>
                <h1 ref={headingRef} tabIndex={-1} style={{ margin: 0, fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.03em", outline: "none" }}>Review your profile</h1>
              </header>

              {[
                { step: 1, title: "Resume", rows: [["File", resumeName ?? "No resume yet"]] },
                {
                  step: 2, title: "Contact & location", rows: [
                    ["Location", [form.city, form.state, COUNTRIES.find((c) => c.iso2 === form.country)?.label].filter(Boolean).join(", ") + (form.postalCode ? ` ${form.postalCode}` : "")],
                    ["Willing to relocate", form.willingToRelocate ? "Yes" : "No"],
                    ["Phone", form.phoneDigits ? formatPhone(toE164(form.phoneDigits, form.dialIso2) ?? form.phoneDigits) : ""],
                  ],
                },
                {
                  step: 3, title: "Job preferences", rows: [
                    ["Desired job title", form.jobTitleOrDesiredRole],
                    ["Job types", form.desiredJobTypes.map((v) => labelOf(JOB_TYPE_OPTIONS, v)).join(", ")],
                    ["Work setting", form.desiredWorkSettings.map((v) => labelOf(WORK_SETTING_OPTIONS, v)).join(", ")],
                    ["Minimum pay", form.desiredPay ? `$${Number(form.desiredPay).toLocaleString("en-US")} ${labelOf(PAY_PERIOD_OPTIONS, form.desiredPayPeriod)}` : ""],
                    ["Start date", labelOf(AVAILABILITY_OPTIONS, form.availability)],
                    ["Authorized to work in the US", form.workAuthorized === null ? "" : form.workAuthorized ? "Yes" : "No"],
                    ["Requires sponsorship", form.requiresSponsorship === null ? "" : form.requiresSponsorship ? "Yes" : "No"],
                    ["Security clearance", labelOf(CLEARANCE_OPTIONS, form.securityClearance)],
                  ],
                },
                {
                  step: 4, title: "Experience & skills", rows: [
                    ["Most recent job", [form.recentJobTitle, form.recentEmployer].filter(Boolean).join(" at ")],
                    ["Experience", form.yearsOfExperience ? `${form.yearsOfExperience} years` : ""],
                    ["Education", labelOf(EDUCATION_OPTIONS, form.educationLevel)],
                    ["Skills", form.skills.join(", ")],
                    ["Summary", form.professionalSummary],
                    ["LinkedIn", form.linkedinUrl],
                  ],
                },
              ].map((section) => (
                <section key={section.title} style={{ border: "1px solid var(--tp-border)", borderRadius: 14, padding: "1rem 1.1rem", display: "grid", gap: "0.6rem", minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                    <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{section.title}</h2>
                    <button type="button" onClick={() => { setError(null); setStep(section.step); }} className="tp-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }} aria-label={`Edit ${section.title}`}>
                      <Pencil size={14} /> Edit
                    </button>
                  </div>
                  <dl style={{ display: "grid", gridTemplateColumns: "minmax(8rem, 12rem) minmax(0, 1fr)", gap: "0.4rem 1rem", margin: 0, fontSize: "0.93rem" }}>
                    {section.rows.map(([k, v]) => (
                      <React.Fragment key={k}>
                        <dt style={{ color: "var(--tp-muted)" }}>{k}</dt>
                        <dd style={{ margin: 0, color: v ? "var(--tp-ink)" : "#64748b", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{v || "—"}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </section>
              ))}
            </>
          )}

          {error && <div role="alert" style={{ color: "#991b1b", background: "#fef2f2", border: "1px solid #fecaca", padding: "0.8rem 1rem", borderRadius: 12, fontWeight: 600 }}>{error}</div>}

          {/* Navigation */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", borderTop: "1px solid var(--tp-border)", paddingTop: "1.1rem" }}>
            {step > 1 ? (
              <button type="button" className="tp-btn-ghost" onClick={back} disabled={saving} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                <ArrowLeft size={16} /> Back
              </button>
            ) : <span />}
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", marginLeft: "auto" }}>
              {step === 1 && !resumeName && (
                <button type="button" className="tp-btn-ghost" onClick={() => void next()} disabled={uploading || saving}>
                  Skip
                </button>
              )}
              {step < LAST_STEP ? (
                <button type="button" className="tp-btn-primary" onClick={() => void next()} disabled={saving || uploading || (step === 1 && !resumeName)}>
                  {saving ? "Saving…" : "Continue"} {!saving && <ArrowRight size={16} />}
                </button>
              ) : (
                <button type="button" className="tp-btn-primary" onClick={() => void finish()} disabled={saving}>
                  {saving ? "Saving…" : "Finish"} {!saving && <Check size={16} />}
                </button>
              )}
            </div>
          </div>
        </div>

        <p style={{ textAlign: "center", margin: 0 }}>
          <button type="button" onClick={() => void finishLater()} disabled={saving} style={{ background: "none", border: "none", color: "var(--tp-muted)", textDecoration: "underline", cursor: "pointer", fontSize: "0.92rem" }}>
            Finish later
          </button>
        </p>
      </div>
    </section>
  );
}
