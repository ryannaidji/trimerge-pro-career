"use client";

// Admin: invite TriMerge recruiters. Employer accounts exist only by invitation (no public employer
// sign-up, no company details: TriMerge is the only company). The invitation email is sent by the API;
// the link is also shown here so it can be shared another way (e.g. before Mailgun is set up).
// Author: Ryan Naidji
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/app/util/session";

type Invitation = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
};

const input: React.CSSProperties = { padding: "0.6rem 0.8rem", borderRadius: "10px", border: "1px solid #94a3b8", fontSize: "0.95rem", minWidth: 0 };
const smallBtn: React.CSSProperties = { padding: "0.4rem 0.75rem", borderRadius: "8px", border: "1px solid #94a3b8", background: "white", cursor: "pointer", fontSize: "0.85rem" };
const STATUS_LABEL: Record<Invitation["status"], string> = { PENDING: "Pending", ACCEPTED: "Accepted", EXPIRED: "Expired", REVOKED: "Revoked" };
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function RecruiterInvitations({ onMessage }: { onMessage: (m: { kind: "ok" | "error"; text: string } | null) => void }) {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [sending, setSending] = useState(false);
  const [lastLink, setLastLink] = useState<{ email: string; url: string } | null>(null);
  const [items, setItems] = useState<Invitation[] | null>(null);

  const load = useCallback(async () => {
    const res = await authFetch("/api/v1/invitations").catch(() => null);
    const data = res && res.ok ? await res.json() : { invitations: [] };
    setItems(data.invitations);
  }, []);
  // Loading the list is the purpose of this effect
  useEffect(() => { void load(); }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    onMessage(null);
    try {
      const res = await authFetch("/api/v1/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, firstName: firstName || undefined, lastName: lastName || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Could not create the invitation");
      setLastLink({ email: data.invitation.email, url: data.inviteUrl });
      onMessage({ kind: "ok", text: `Invitation sent to ${data.invitation.email}. The link works for 7 days.` });
      setEmail(""); setFirstName(""); setLastName("");
      await load();
    } catch (err) {
      onMessage({ kind: "error", text: err instanceof Error ? err.message : "Could not create the invitation" });
    } finally {
      setSending(false);
    }
  }

  async function revoke(inv: Invitation) {
    if (!window.confirm(`Revoke the invitation for ${inv.email}? The link will stop working.`)) return;
    const res = await authFetch(`/api/v1/invitations/${inv.id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      onMessage({ kind: "error", text: "Could not revoke the invitation." });
      return;
    }
    onMessage({ kind: "ok", text: `Invitation for ${inv.email} revoked.` });
    if (lastLink?.email === inv.email) setLastLink(null);
    await load();
  }

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <div>
        <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Invite a TriMerge recruiter</h2>
        <p style={{ margin: "0.35rem 0 0", color: "#475569" }}>
          Employer accounts are created by invitation only. The person receives an email with a link to set their name and password (valid 7 days, single use).
        </p>
      </div>

      <form onSubmit={invite} style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", alignItems: "flex-end" }}>
        <label style={{ display: "grid", gap: "0.25rem", flex: "2 1 16rem" }}>
          <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>Email *</span>
          <input type="email" required style={input} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@trimergeconsulting.com" />
        </label>
        <label style={{ display: "grid", gap: "0.25rem", flex: "1 1 9rem" }}>
          <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>First name</span>
          <input style={input} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: "0.25rem", flex: "1 1 9rem" }}>
          <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>Last name</span>
          <input style={input} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </label>
        <button type="submit" className="tp-btn-primary" disabled={sending}>{sending ? "Sending…" : "Send invitation"}</button>
      </form>

      {lastLink && (
        <div style={{ padding: "0.85rem 1rem", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe", display: "grid", gap: "0.4rem" }}>
          <span style={{ fontWeight: 700 }}>Invitation link for {lastLink.email}</span>
          <span style={{ fontSize: "0.85rem", color: "#334155" }}>Emails are only printed in the API logs until Mailgun is set up, so you can also share this link directly.</span>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <input readOnly aria-label="Invitation link" value={lastLink.url} style={{ ...input, flex: "1 1 20rem" }} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" style={smallBtn} onClick={() => { void navigator.clipboard?.writeText(lastLink.url); onMessage({ kind: "ok", text: "Link copied." }); }}>Copy link</button>
          </div>
        </div>
      )}

      <div>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>Invitations</h3>
        {items === null ? (
          <p style={{ color: "#475569" }}>Loading…</p>
        ) : items.length === 0 ? (
          <p style={{ color: "#475569" }}>No invitations yet.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ padding: "0.5rem" }}>Email</th>
                <th style={{ padding: "0.5rem" }}>Name</th>
                <th style={{ padding: "0.5rem" }}>Status</th>
                <th style={{ padding: "0.5rem" }}>Sent</th>
                <th style={{ padding: "0.5rem" }}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((inv) => (
                <tr key={inv.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.5rem", overflowWrap: "anywhere" }}>{inv.email}</td>
                  <td style={{ padding: "0.5rem" }}>{[inv.firstName, inv.lastName].filter(Boolean).join(" ") || "–"}</td>
                  <td style={{ padding: "0.5rem" }}>
                    {STATUS_LABEL[inv.status]}
                    {inv.status === "PENDING" && <span style={{ color: "#475569" }}> · until {fmt(inv.expiresAt)}</span>}
                    {inv.status === "ACCEPTED" && inv.acceptedAt && <span style={{ color: "#475569" }}> · {fmt(inv.acceptedAt)}</span>}
                  </td>
                  <td style={{ padding: "0.5rem" }}>{fmt(inv.createdAt)}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>
                    {inv.status === "PENDING" && <button type="button" style={smallBtn} onClick={() => void revoke(inv)} aria-label={`Revoke invitation for ${inv.email}`}>Revoke</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
