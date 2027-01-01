"use client";

// Account settings: your name (recruiters and admins; candidates change it in Profile), change
// password (#57) and delete the account (#58). Candidates reach it from Profile > "Recruiters can
// find you" > Password and account; recruiters and admins from their menus.
// See docs/navigation.md. Author: Ryan Naidji
import Link from "next/link";
import { useUser } from "@/contexts/userContext/userContext";
import { ChangePasswordForm, DeleteAccountForm, NameForm } from "@/app/components/ui/AccountSettings";

export default function SettingsPage() {
  const { state, setUser } = useUser();
  const u = state.user;
  const isCandidate = state.user?.accountType === "TALENT";
  // The API refuses to delete admin accounts, so admins are not offered the form
  const canDeleteAccount = state.user?.accountType !== "ADMIN";

  return (
    <div className="tp-container" style={{ padding: "2.5rem 0", display: "grid", gap: "1.25rem", maxWidth: "40rem" }}>
      <header>
        {isCandidate && <Link href="/profile" className="pv-link">← Back to profile</Link>}
        <h1 style={{ fontSize: "clamp(1.8rem, 4vw, 2.4rem)", margin: "0.5rem 0 0" }}>{isCandidate ? "Password and account" : "Settings"}</h1>
        <p style={{ margin: "0.3rem 0 0", color: "#475569" }}>Signed in as {state.user?.email}</p>
      </header>

      {!isCandidate && u && (
        <NameForm
          key={u.id as string}
          firstName={String(u.profile?.firstName ?? "")}
          lastName={String(u.profile?.lastName ?? "")}
          // Keep the signed-in user (top bars, menus) in step with the new name
          onSaved={(names) => setUser({ ...u, profile: { ...(u.profile ?? {}), ...names } })}
          className="tp-card"
          style={{ padding: "1.5rem" }}
          labelledBy="name-heading"
          heading={<h2 id="name-heading" style={{ margin: 0, fontSize: "1.2rem" }}>Your name</h2>}
        />
      )}

      <ChangePasswordForm
        className="tp-card"
        style={{ padding: "1.5rem" }}
        labelledBy="pw-heading"
        heading={<h2 id="pw-heading" style={{ margin: 0, fontSize: "1.2rem" }}>Change password</h2>}
      />

      {canDeleteAccount && (
        <DeleteAccountForm
          className="tp-card"
          style={{ padding: "1.5rem", borderColor: "#fecaca" }}
          labelledBy="delete-heading"
          heading={<h2 id="delete-heading" style={{ margin: 0, fontSize: "1.2rem", color: "#991b1b" }}>Delete account</h2>}
        />
      )}
    </div>
  );
}
