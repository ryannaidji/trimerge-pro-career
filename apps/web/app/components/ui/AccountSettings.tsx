"use client";

// Account settings forms: your name, change password (#57) and delete the account (#58).
// Used on /settings (candidates change their name in Profile).
// See docs/navigation.md. Author: Ryan Naidji
import { useState } from "react";
import { authFetch } from "@/app/util/session";
import { API_URL } from "@/app/util/apiUrl";

const field: React.CSSProperties = { padding: "0.7rem 0.9rem", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: "1rem", width: "100%", boxSizing: "border-box" };
const labelStyle: React.CSSProperties = { display: "grid", gap: "0.35rem", fontWeight: 700, fontSize: "0.9rem" };
type Msg = { kind: "ok" | "error"; text: string } | null;

function Message({ m }: { m: Msg }) {
  return (
    <div aria-live="polite">
      {m && (
        <p role={m.kind === "error" ? "alert" : "status"} style={{ margin: 0, padding: "0.7rem 0.9rem", borderRadius: 10, background: m.kind === "ok" ? "#ecfdf5" : "#fef2f2", color: m.kind === "ok" ? "#065f46" : "#991b1b" }}>
          {m.text}
        </p>
      )}
    </div>
  );
}

/** First and last name (PATCH /api/v1/settings/name); `onSaved` gets the saved names. */
export function NameForm({ firstName, lastName, onSaved, className, style, labelledBy, heading }: {
  firstName: string; lastName: string; onSaved: (names: { firstName: string; lastName: string }) => void;
  className?: string; style?: React.CSSProperties; labelledBy?: string; heading?: React.ReactNode;
}) {
  const [first, setFirst] = useState(firstName);
  const [last, setLast] = useState(lastName);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!first.trim() || !last.trim()) return setMsg({ kind: "error", text: "Enter your first and last name." });
    setBusy(true);
    try {
      const res = await authFetch("/api/v1/settings/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: first.trim(), lastName: last.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not save your name");
      onSaved(data.user);
      setFirst(data.user.firstName); setLast(data.user.lastName);
      setMsg({ kind: "ok", text: "Your name has been saved." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Could not save your name" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={className} style={{ display: "grid", gap: "1rem", ...style }} aria-labelledby={labelledBy} noValidate>
      {heading}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(12rem, 100%), 1fr))", gap: "0.85rem" }}>
        <label style={labelStyle}>First name<input style={field} autoComplete="given-name" required value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <label style={labelStyle}>Last name<input style={field} autoComplete="family-name" required value={last} onChange={(e) => setLast(e.target.value)} /></label>
      </div>
      <Message m={msg} />
      <div><button type="submit" className="tp-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save name"}</button></div>
    </form>
  );
}

/** The password fields and button; `actions` is shown next to the submit button (e.g. Cancel). */
export function ChangePasswordForm({ actions, className, style, labelledBy, heading }: {
  actions?: React.ReactNode; className?: string; style?: React.CSSProperties; labelledBy?: string; heading?: React.ReactNode;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (next.length < 12) return setMsg({ kind: "error", text: "The new password must be at least 12 characters." });
    if (next !== confirm) return setMsg({ kind: "error", text: "The new passwords do not match." });
    setBusy(true);
    try {
      const res = await authFetch("/api/v1/settings/change-password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not change your password");
      // Changing the password signs out every device (refresh tokens revoked). Sign this
      // device back in with the new password so the current session keeps working.
      try {
        const email = (JSON.parse(localStorage.getItem("tm_user") || "{}") as { email?: string }).email;
        if (email) {
          const login = await fetch(`${API_URL}/api/v1/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password: next }),
          });
          const tokens = await login.json().catch(() => ({}));
          if (login.ok && tokens.accessToken) {
            localStorage.setItem("tm_token", tokens.accessToken);
            if (tokens.refreshToken) localStorage.setItem("tm_refresh", tokens.refreshToken);
          }
        }
      } catch { /* the user can still sign in again manually */ }
      setCurrent(""); setNext(""); setConfirm("");
      setMsg({ kind: "ok", text: "Your password has been changed." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Could not change your password" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={className} style={{ display: "grid", gap: "1rem", ...style }} aria-labelledby={labelledBy}>
      {heading}
      <label style={labelStyle}>Current password<input style={field} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
      <label style={labelStyle}>New password (at least 12 characters)<input style={field} type="password" autoComplete="new-password" required minLength={12} value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <label style={labelStyle}>Confirm new password<input style={field} type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
      <Message m={msg} />
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <button type="submit" className="tp-btn-primary" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
        {actions}
      </div>
    </form>
  );
}

/** Password confirmation and the red delete button. The API refuses admin accounts. */
export function DeleteAccountForm({ actions, className, style, labelledBy, heading }: {
  actions?: React.ReactNode; className?: string; style?: React.CSSProperties; labelledBy?: string; heading?: React.ReactNode;
}) {
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!window.confirm("Delete your account permanently? Your profile, documents, saved jobs and applications will be removed. This cannot be undone.")) return;
    setBusy(true);
    try {
      const res = await authFetch("/api/v1/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not delete your account");
      try { ["tm_token", "tm_refresh", "tm_user"].forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
      window.location.assign("/?account=deleted");
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Could not delete your account" });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={className} style={{ display: "grid", gap: "1rem", ...style }} aria-labelledby={labelledBy}>
      {heading}
      <p style={{ margin: 0, color: "#475569" }}>
        This permanently removes your account and its data: profile, uploaded documents, saved jobs and applications
        (recruiters: the TriMerge job posts you manage).
      </p>
      <label style={labelStyle}>Confirm with your password<input style={field} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <Message m={msg} />
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <button type="submit" disabled={busy} style={{ padding: "0.75rem 1.25rem", borderRadius: 12, border: "1px solid #b91c1c", background: "#b91c1c", color: "white", fontWeight: 700, cursor: "pointer" }}>
          {busy ? "Deleting…" : "Delete my account"}
        </button>
        {actions}
      </div>
    </form>
  );
}
