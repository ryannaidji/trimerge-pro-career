"use client";

// Shared by the Candidates list and the candidate page: types, hiring stages, private marks,
// and the list context used for "2 of 20" / previous / next on the candidate page.
// Author: Ryan Naidji
import { Check, HelpCircle, X } from "lucide-react";
import { authFetch } from "@/app/util/session";

export type Stage = "PENDING" | "REVIEWED" | "SHORTLISTED" | "INTERVIEWING" | "REJECTED" | "HIRED";
export type Interest = "YES" | "MAYBE" | "NO";

export const STAGES: { value: Stage; label: string }[] = [
  { value: "PENDING", label: "New" },
  { value: "REVIEWED", label: "Reviewed" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "INTERVIEWING", label: "Interviewing" },
  { value: "REJECTED", label: "Not selected" },
  { value: "HIRED", label: "Hired" },
];
export const stageLabel = (s: string) => STAGES.find((x) => x.value === s)?.label ?? s;

export type Item = {
  id: string;
  status: Stage;
  interest: Interest | null;
  createdAt: string;
  coverLetter?: string;
  resumeFileUrl?: string;
  coverLetterFileUrl?: string;
  isUsCitizen?: boolean;
  job: { id: string; title: string; location: string } | null;
  candidate: {
    id: string | null; name: string; email?: string; title: string; location: string; yearsOfExperience: string;
    skills: string[]; summary: string; phoneNumber?: string; linkedinUrl?: string; portfolioUrl?: string;
  };
  match?: { score: number; matchedSkills: string[]; appliedTo: string[] };
  // Advisory AI match score, when the applicant has been scored
  ai?: { score: number; recommendation: string } | null;
};

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

const INTERESTS: { value: Interest; label: string; icon: typeof Check }[] = [
  { value: "YES", label: "Shortlist", icon: Check },
  { value: "MAYBE", label: "Maybe", icon: HelpCircle },
  { value: "NO", label: "Not interested", icon: X },
];

export function InterestButtons({ item, onMark }: { item: Item; onMark: (v: Interest) => void }) {
  return (
    <div role="group" aria-label={`Your mark for ${item.candidate.name}`} className="emp-interest">
      {INTERESTS.map(({ value, label, icon: Icon }) => (
        <button key={value} type="button" aria-pressed={item.interest === value} aria-label={`${label}: ${item.candidate.name}`} title={label} onClick={() => onMark(value)} className={`emp-interest-${value.toLowerCase()}`}>
          <Icon size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** Save the private mark; clicking the active mark clears it. Returns the new value, or undefined on error. */
export async function saveMark(item: Item, value: Interest): Promise<Interest | null | undefined> {
  const next = item.interest === value ? null : value;
  const res = await authFetch(`/api/v1/applications/${item.id}/interest`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ interest: next }),
  }).catch(() => null);
  return res && res.ok ? next : undefined;
}

// The list the recruiter came from (current page of results), for previous / next on the candidate page
const LIST_KEY = "tm_candidate_list";
export type ListContext = { ids: string[]; backHref: string; label: string };

export function rememberList(ctx: ListContext) {
  try { sessionStorage.setItem(LIST_KEY, JSON.stringify(ctx)); } catch { /* storage unavailable */ }
}

export function readList(): ListContext | null {
  try {
    const raw = sessionStorage.getItem(LIST_KEY);
    return raw ? (JSON.parse(raw) as ListContext) : null;
  } catch {
    return null;
  }
}
