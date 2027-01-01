"use client"

// Sign up (candidates only: TriMerge recruiter accounts are created by invitation, /accept-invite).
// One short card: name, email, password twice, terms, then email verification.
// See docs/sign-up.md. Author: Ryan Naidji
import { useRegister } from '@/hooks/useRegister';
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useState } from 'react'
import SlowRequestNotice from '@/app/components/ui/SlowRequestNotice'
import SocialSignIn from '@/app/components/ui/SocialSignIn'
import { Eye, EyeOff } from 'lucide-react';

function PasswordField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
    const [show, setShow] = useState(false);
    return (
        <div className="jn-field">
            <label htmlFor={id}>{label}</label>
            {hint && <span id={`${id}-hint`} className="jn-hint">{hint}</span>}
            <div className="jn-password">
                <input id={id} type={show ? 'text' : 'password'} autoComplete="new-password" required value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={show}>
                    {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
            </div>
        </div>
    );
}

export default function JoinNowClient() {
    const { register, loading, error } = useRegister();
    const router = useRouter();

    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [terms, setTerms] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLocalError(null);
        const name = fullName.trim();
        const address = email.trim();

        if (!name || !address || !password || !confirmPassword) return setLocalError('Complete all fields to continue.');
        if (password.length < 12) return setLocalError('Use at least 12 characters for your password.');
        if (password !== confirmPassword) return setLocalError('Passwords do not match.');
        if (!terms) return setLocalError('Accept the Terms of Use to continue.');

        const role = 'Candidate' as const;
        const result = await register({ fullName: name, email: address, password, confirmPassword, agreeToTerms: terms, role });
        if (result) router.replace('/email-sent?email=' + encodeURIComponent(address) + '&role=' + encodeURIComponent(role));
    };

    // Errors stay visible until the user submits again (WCAG 2.2.1: no time limit on reading, #32)
    return (
        <div className="tp-backdrop jn-page">
            <section className="jn-card" aria-labelledby="jn-title">
                <h1 id="jn-title">Create your account</h1>
                <p className="jn-lead">Apply to TriMerge jobs and follow your applications.</p>

                <div className="jn-split">
                    <div className="jn-side">
                        <p className="jn-side-title">Continue with an account you already have</p>
                        <SocialSignIn />
                    </div>
                    <div className="jn-or" aria-hidden="true"><span>or</span></div>
                    <form onSubmit={onSubmit} className="jn-form" noValidate>
                        <div className="jn-field">
                            <label htmlFor="jn-name">Full name</label>
                            <input id="jn-name" type="text" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                        </div>
                        <div className="jn-field">
                            <label htmlFor="jn-email">Email</label>
                            <input id="jn-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                        </div>
                        <PasswordField id="jn-password" label="Password" hint="At least 12 characters." value={password} onChange={setPassword} />
                        <PasswordField id="jn-confirm" label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} />

                        <label className="jn-check">
                            <input type="checkbox" id="terms" name="terms" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                            <span>I agree to the <Link href="/terms-of-use">Terms of Use</Link> and the <Link href="/privacy-policy">Privacy Policy</Link>.</span>
                        </label>

                        {(localError || error) && <p role="alert" className="jn-error">{localError || error}</p>}
                        <SlowRequestNotice active={loading} />
                        <button type="submit" disabled={loading} className="tp-btn-primary jn-submit">
                            {loading ? 'Creating account…' : 'Create account'}
                        </button>
                    </form>
                </div>

                <p className="jn-alt">Already have an account? <Link href="/login">Log in</Link></p>
                <p className="jn-note">TriMerge recruiter? Recruiter accounts are created by invitation.</p>
            </section>
        </div>
    )
}
