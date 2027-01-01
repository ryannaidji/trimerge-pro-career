"use client"

// Log in: one short card (email, password with "Forgot password?", Log in, link to sign up), the
// same look as the sign-up page. Errors stay until the next try (WCAG 2.2.1, #32).
// See docs/sign-up.md. Author: Ryan Naidji

import SlowRequestNotice from '@/app/components/ui/SlowRequestNotice'
import SocialSignIn from '@/app/components/ui/SocialSignIn'
import { useLogin } from '@/hooks/useLogin';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

function LoginPage() {
  const { login, loading, error } = useLogin();
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const router = useRouter()

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const user = await login({ email, password });

    if (!user) return;

    const resolvedUser = (user as { user?: { accountType?: string; isVerified?: boolean; profile?: { firstName?: string }; email?: string; status?: string } }).user ?? (user as { accountType?: string; isVerified?: boolean; profile?: { firstName?: string }; email?: string; status?: string });
    const accountType = (resolvedUser?.accountType || '').toLowerCase();
    const isVerified = resolvedUser?.isVerified !== false;

    if (!isVerified) {
      router.replace(`/email-sent?email=${encodeURIComponent(email)}&role=${encodeURIComponent(resolvedUser?.accountType || 'Candidate')}`);
      return;
    }

    // Candidates who did not finish onboarding go back to the wizard, which resumes at the saved step
    const progress = resolvedUser as { onboardingCompleted?: boolean; onboardingStep?: number };
    const finished = progress.onboardingCompleted !== false;

    if (accountType === 'admin') {
      router.replace('/admin');
      return;
    }

    if (accountType === 'candidate' || accountType === 'talent') {
      router.replace(finished ? '/browse-jobs' : '/personal-information');
      return;
    }

    if (accountType === 'recruiter' || accountType === 'employer') {
      // TriMerge recruiter accounts are complete from the invitation (no company details to fill in)
      router.replace('/employer');
      return;
    }

    router.replace('/browse-jobs');
  }

  return (
    <div className="tp-backdrop jn-page">
      <section className="jn-card" aria-labelledby="login-title">
        <h1 id="login-title">Log in</h1>

        <div className="jn-split">
          <div className="jn-side">
            <p className="jn-side-title">Continue with an account you already have</p>
            <SocialSignIn />
          </div>
          <div className="jn-or" aria-hidden="true"><span>or</span></div>
          <form onSubmit={onSubmit} className="jn-form" noValidate>
            <div className="jn-field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="jn-field">
              <div className="jn-label-row">
                <label htmlFor="password">Password</label>
                <Link href="/forgot-password">Forgot password?</Link>
              </div>
              <div className="jn-password">
                <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>

            {error && <p role="alert" className="jn-error">{error}</p>}
            <SlowRequestNotice active={loading} />
            <button type="submit" disabled={loading} className="tp-btn-primary jn-submit">
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>
        </div>

        <p className="jn-alt">New to TriMergePRO? <Link href="/join-now">Create an account</Link></p>
      </section>
    </div>
  );
}

export default LoginPage;