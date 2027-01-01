"use client";

// Recommended jobs are turned off for now; old links go to Browse jobs.
// Kept for old links and bookmarks (docs/simplified-candidate-pages.md). Author: Ryan Naidji
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Page() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/browse-jobs");
  }, [router]);
  return <p role="status" style={{ padding: "4rem 1rem", textAlign: "center" }}>Redirecting…</p>;
}
