"use client";

// Accept an employer invitation: the invited TriMerge recruiter sets their name and password.
// The link (?token=…) comes from the invitation email; the account is created verified and signed in.
// Author: Ryan Naidji
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { API_URL } from "@/app/util/apiUrl";
import { useUser } from "@/contexts/userContext/userContext";
import { AuthShell } from "../../components/ui/AuthShell";

const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "0.95rem 1rem", borderRadius: "16px", border: "1px solid rgba(148,163,184,0.45)" };

export default function AcceptInviteClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useUser();
  const token = params.get("token") ?? "";

  const [invite, setInvite] = useState<{ email: string; firstName: string; lastName: string } | null>(null);
  const [linkError, setLinkError] = useState<string | null>(token ? null : "This page needs the link from your invitation email.");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/api/v1/invitations/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.message || "This invitation link is not valid.");
        setInvite(d.invitation);
        setFullName([d.invitation.firstName, d.invitation.lastName].filter(Boolean).join(" "));
      })
      .catch((e) => setLinkError(e instanceof Error ? e.message : "This invitation link is not valid."));
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 12) return setError("Use at least 12 characters for your password.");
    if (password !== confirmPassword) return setError("The passwords do not match.");
    if (!terms) return setError("Please accept the Terms of Service and Privacy Policy.");
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/invitations/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, fullName, password, confirmPassword, agreeToTerms: terms }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not create your account.");
      setUser(data); // stores the tokens and the user, like a normal sign-in
      router.replace("/employer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell
      eyebrow="TriMerge recruiters"
      title="Join TriMergePRO Careers"
      subtitle="You have been invited to post TriMerge jobs and manage candidates. Set your name and password to create your account."
      groupsTitle="As a TriMerge recruiter you can"
      groups={[{ title: "Recruiting", items: ["Post and manage TriMerge jobs", "Review candidates and hiring stages", "Find people who applied to other jobs"] }]}
      footer={<span style={{ color: "var(--tp-muted)" }}>Already have an account? <Link href="/login" className="tp-footer-link" style={{ fontWeight: 800, color: "var(--tp-primary)" }}>Log in</Link></span>}
    >
      {linkError ? (
        <div role="alert" style={{ display: "grid", gap: "0.75rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.6rem" }}>Invitation not available</h2>
          <p className="tp-lead" style={{ margin: 0 }}>{linkError}</p>
          <p style={{ margin: 0, color: "var(--tp-muted)" }}>Contact <a href="mailto:careers@trimergeconsulting.com">careers@trimergeconsulting.com</a> for a new invitation.</p>
        </div>
      ) : !invite ? (
        <p role="status" className="tp-lead">Checking your invitation…</p>
      ) : (
        <form onSubmit={onSubmit} style={{ display: "grid", gap: "1rem" }}>
          <div>
            <div className="tp-kicker">Create your account</div>
            <h2 style={{ margin: "0.35rem 0 0", fontSize: "2rem", letterSpacing: "-0.04em" }}>Welcome to TriMerge</h2>
            <p className="tp-lead" style={{ marginTop: "0.6rem", overflowWrap: "anywhere" }}>Your account will use <strong>{invite.email}</strong>.</p>
          </div>
          <label style={{ display: "grid", gap: "0.45rem" }}>
            <span style={{ fontWeight: 800 }}>Full name</span>
            <input name="name" autoComplete="name" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} className="tp-card" style={field} />
          </label>
          <label style={{ display: "grid", gap: "0.45rem" }}>
            <span style={{ fontWeight: 800 }}>Password (at least 12 characters)</span>
            <div style={{ position: "relative" }}>
              <input type={show ? "text" : "password"} name="new-password" autoComplete="new-password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} className="tp-card" style={{ ...field, paddingRight: "3rem" }} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} style={{ position: "absolute", right: "0.75rem", top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "var(--tp-muted)" }}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          <label style={{ display: "grid", gap: "0.45rem" }}>
            <span style={{ fontWeight: 800 }}>Confirm password</span>
            <input type={show ? "text" : "password"} name="confirm-password" autoComplete="new-password" required minLength={12} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="tp-card" style={field} />
          </label>
          <label style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start" }}>
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} style={{ marginTop: "0.25rem" }} />
            <span>I agree to the <Link href="/terms-of-use">Terms of Service</Link> and <Link href="/privacy-policy">Privacy Policy</Link>.</span>
          </label>
          {error && <p role="alert" style={{ margin: 0, color: "#991b1b", background: "#fef2f2", padding: "0.75rem 1rem", borderRadius: 12, fontWeight: 600 }}>{error}</p>}
          <button type="submit" className="tp-btn-primary" disabled={saving}>{saving ? "Creating your account…" : "Create my account"}</button>
        </form>
      )}
    </AuthShell>
  );
}
