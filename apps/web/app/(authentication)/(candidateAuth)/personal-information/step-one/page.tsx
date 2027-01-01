"use client";

// The onboarding is now one wizard at /personal-information, which resumes at the saved step.
// This address is kept for old links and bookmarks.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Page() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/personal-information");
  }, [router]);
  return <p role="status" style={{ padding: "4rem 1rem", textAlign: "center" }}>Redirecting…</p>;
}
