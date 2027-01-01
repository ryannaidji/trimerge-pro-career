"use client"

import React from 'react'

import Image from 'next/image';
import Link from 'next/link';
import { useUser } from '@/contexts/userContext/userContext';
import { usePathname } from 'next/navigation';
import { LogOut, Search, Briefcase, UserRound, LayoutDashboard, Settings } from 'lucide-react';

function Navbar() {
  const { state, logout } = useUser()
  const user = state.user
  const pathname = usePathname()
  const displayName = user?.profile?.firstName ? `${user.profile.firstName}${user.profile.lastName ? ' ' + user.profile.lastName : ''}` : (user?.email ?? null)
  const isEmployer = user?.accountType === 'EMPLOYER'
  const isAdmin = user?.accountType === 'ADMIN'
  const isCandidate = !!user && !isEmployer && !isAdmin

  // Signed-in users get a red Log out button instead of an account menu (docs/navigation.md)
  const LogoutButton = (
    <button type="button" onClick={() => logout()} className="tp-nav-logout">
      <LogOut size={16} aria-hidden="true" /> Log out
    </button>
  )

  // The employer portal has its own top bar and navigation (EmployerShell)
  if (pathname === '/employer' || pathname?.startsWith('/employer/')) return null

  // Employer-specific slim navbar
  if (isEmployer && user) {
    return (
      <nav style={{ position: 'sticky', top: 0, zIndex: 100, borderBottom: '1px solid rgba(148,163,184,0.15)', background: 'white', boxShadow: '0 1px 3px rgba(15,23,42,0.06)' }}>
        <div className="tp-container" style={{ padding: '0.65rem 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
              <Image src="/Logo.png" alt="TriMergePRO Logo" width={190} height={84} style={{ objectFit: 'contain', height: '2.2rem', width: 'auto' }} />
            </Link>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <Link href="/employer" className="tp-nav-link nav-emp-dash" style={{ fontSize: '0.875rem' }}>Dashboard</Link>
              <Link href="/employer/talent-search" className="tp-nav-link" style={{ fontSize: '0.875rem' }}>Find talent</Link>
              <Link href="/settings" className="tp-nav-link nav-emp-dash" style={{ fontSize: '0.875rem' }}>Settings</Link>
              {/* <Link href="/help" className="tp-nav-link" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.875rem', color: '#475569' }}>
                <HelpCircle size={15} />
                Help
              </Link>

              <button type="button" title="Notifications" style={{ padding: '0.5rem', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer', color: '#475569', display: 'grid', placeItems: 'center' }}>
                <Bell size={17} />
              </button>

              <button type="button" title="Messages" style={{ padding: '0.5rem', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer', color: '#475569', display: 'grid', placeItems: 'center' }}>
                <MessageSquare size={17} />
              </button> */}

              <div style={{ width: '1px', height: '1.5rem', background: 'rgba(148,163,184,0.25)', margin: '0 0.25rem' }} />

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0.65rem', borderRadius: '8px', background: '#f8fafc', border: '1px solid rgba(148,163,184,0.15)' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '999px', background: 'linear-gradient(135deg, #0b1f44, #1b3f8b)', color: 'white', display: 'grid', placeItems: 'center', fontSize: '0.65rem', fontWeight: 800, flexShrink: 0 }}>
                  {(displayName ?? 'R').charAt(0).toUpperCase()}
                </div>
                <span className="nav-email" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.email}
                </span>
              </div>

              {LogoutButton}
            </div>
          </div>
        </div>
      </nav>
    )
  }

  // Main navbar (docs/navigation.md): only what people use. Visitors: Find jobs, Log in, Sign up.
  // Candidates: Find jobs, My jobs, Profile (account settings included) and Log out.
  // Admins: Dashboard, Settings and Log out. About and Contact live in the footer.
  const links = isCandidate
    ? [
        { href: '/browse-jobs', label: 'Find jobs', Icon: Search },
        { href: '/applications', label: 'My jobs', Icon: Briefcase },
        { href: '/profile', label: 'Profile', Icon: UserRound },
      ]
    : isAdmin
      ? [
          { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
          { href: '/settings', label: 'Settings', Icon: Settings },
        ]
      : []
  return (
    <nav className="tp-nav" aria-label="Main">
      <div className="tp-container tp-nav-row">
        <Link href={isAdmin ? '/admin' : '/'} className="tp-nav-logo">
          <Image src="/Logo.png" alt="TriMergePRO home" width={190} height={84} style={{ objectFit: 'contain', height: '100%', width: 'auto' }} />
        </Link>

        <div className="tp-nav-actions">
          {!user && (
            <Link href="/browse-jobs" className="tp-nav-link tp-nav-findjobs--visitor" aria-current={pathname === '/browse-jobs' ? 'page' : undefined}>
              Find jobs
            </Link>
          )}
          {links.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="tp-nav-link tp-nav-iconlink" aria-current={pathname === href ? 'page' : undefined}>
              <Icon size={18} aria-hidden="true" />
              <span className="tp-nav-text">{label}</span>
            </Link>
          ))}
          {user ? LogoutButton : (
            <>
              <Link href="/login" className="tp-nav-link">Log in</Link>
              <Link href="/join-now" className="tp-btn-primary tp-nav-signup">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar
