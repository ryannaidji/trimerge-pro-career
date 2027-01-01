"use client"

// Finishing the onboarding now goes straight to the jobs (docs/simplified-candidate-pages.md).
// This address is kept for old links. Author: Ryan Naidji
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export default function Page() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/browse-jobs')
  }, [router])
  return <p role="status" style={{ padding: '4rem 1rem', textAlign: 'center' }}>Redirecting…</p>
}
