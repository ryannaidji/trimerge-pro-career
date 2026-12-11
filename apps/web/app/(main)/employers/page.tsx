import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, BarChart3, ClipboardList, ShieldCheck, Sparkles, Users } from 'lucide-react'

const features = [
  { title: 'One place for every opening', description: 'TriMerge HR posts each role here once, instead of copying it to every job board.', icon: ClipboardList },
  { title: 'Invitation-only recruiter accounts', description: 'Only TriMerge recruiters invited by an administrator can post jobs or see candidates.', icon: ShieldCheck },
  { title: 'Candidates apply directly', description: 'People apply to TriMerge on this site with one profile, without going through Indeed or LinkedIn.', icon: Users },
  { title: 'Shared hiring pipeline', description: 'The whole HR team sees every applicant, from new application to hire, with private notes and marks.', icon: ClipboardList },
  { title: 'AI ranking, a person decides', description: 'An advisory AI score suggests the strongest applicants; a TriMerge recruiter makes every decision.', icon: Sparkles },
  { title: 'A growing talent pool', description: 'Past applicants stay searchable, so TriMerge can reach them again for new openings.', icon: BarChart3 },
]

const steps = [
  { title: 'Accept your invitation', text: 'A TriMerge administrator invites you by email; you choose your password.' },
  { title: 'Post the TriMerge opening', text: 'Add the role, requirements and pay; it appears on the TriMerge careers site.' },
  { title: 'Review and hire', text: 'Review applicants with the team, interview the best ones and hire.' },
]

export default function EmployersPage() {
  return (
    <div className="tp-shell" style={{ overflow: 'hidden' }}>
      <section style={{ padding: '3rem 0 5rem' }}>
        <div className="tp-container" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
          <div className="auth-span-7">
            <div className="tp-card-soft tp-fade-up" style={{ position: 'relative', overflow: 'hidden', padding: '2rem' }}>
              <div style={{ position: 'absolute', inset: 'auto -4rem -4rem auto', width: '16rem', height: '16rem', borderRadius: '999px', background: 'radial-gradient(circle, rgba(245,166,35,0.18), rgba(245,166,35,0) 70%)', filter: 'blur(10px)' }} />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div className="tp-kicker">For TriMerge recruiters</div>
                <h1 className="tp-title" style={{ fontSize: 'clamp(2.6rem, 6vw, 4.25rem)', margin: '0.5rem 0 0' }}>
                  TriMerge hiring, in one place.
                </h1>
                <p className="tp-lead" style={{ fontSize: '1.08rem', marginTop: '1.2rem', maxWidth: '38rem' }}>
                  This is the TriMerge careers site. The TriMerge HR team posts every opening here, candidates apply directly, and recruiters review every application together, instead of searching Indeed, LinkedIn and email.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginTop: '1.5rem' }}>
                  <Link href="/login" className="tp-btn-primary">
                    Recruiter login
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="auth-span-5">
            <Image src="/recruiter.svg" alt="Illustration of a recruiter reviewing candidates" width={551} height={536} style={{ width: '100%', height: 'auto' }} />
          </div>
        </div>
      </section>

      <section style={{ padding: '0 0 5rem' }}>
        <div className="tp-container">
          <div style={{ marginBottom: '1.3rem' }}>
            <div className="tp-kicker">Built for the TriMerge HR team</div>
            <h2 className="tp-title" style={{ fontSize: 'clamp(2rem, 4vw, 3.1rem)', margin: '0.35rem 0 0' }}>Everything TriMerge needs to hire.</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(17rem, 1fr))', gap: '1rem' }}>
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <div key={feature.title} className="tp-card" style={{ padding: '1.25rem' }}>
                  <div style={{ width: '2.75rem', height: '2.75rem', borderRadius: '14px', background: 'rgba(27, 63, 139,0.1)', display: 'grid', placeItems: 'center' }}>
                    <Icon size={18} color="var(--tp-primary)" />
                  </div>
                  <h3 style={{ margin: '0.9rem 0 0', fontSize: '1.15rem', letterSpacing: '-0.03em' }}>{feature.title}</h3>
                  <p style={{ margin: '0.5rem 0 0', color: 'var(--tp-muted)', lineHeight: 1.6, fontSize: '0.93rem' }}>{feature.description}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section style={{ padding: '0 0 5rem' }}>
        <div className="tp-container">
          <div className="tp-card-soft" style={{ padding: '2rem' }}>
            <div className="tp-kicker">How hiring works</div>
            <h2 style={{ margin: '0.35rem 0 0', fontSize: 'clamp(1.8rem, 3vw, 2.7rem)', letterSpacing: '-0.04em' }}>From invitation to hire in three steps.</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(16rem, 1fr))', gap: '1rem', marginTop: '1.25rem' }}>
              {steps.map((step, index) => (
                <div key={step.title} style={{ display: 'flex', gap: '0.95rem', padding: '1rem', borderRadius: '18px', background: 'rgba(255,255,255,0.72)', border: '1px solid rgba(148,163,184,0.14)' }}>
                  <div style={{ width: '2.3rem', height: '2.3rem', borderRadius: '999px', background: 'var(--tp-gold)', color: 'var(--tp-navy)', display: 'grid', placeItems: 'center', fontWeight: 800, flexShrink: 0 }}>{index + 1}</div>
                  <div>
                    <div style={{ fontWeight: 800 }}>{step.title}</div>
                    <div className="tp-lead" style={{ fontSize: '0.96rem', marginTop: '0.25rem' }}>{step.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section style={{ padding: '0 0 5rem' }}>
        <div className="tp-container">
          <div className="tp-card" style={{ padding: '2rem', textAlign: 'center', background: 'linear-gradient(135deg, rgba(7,23,46,0.98), rgba(27, 63, 139,0.9))', color: 'white' }}>
            <h2 style={{ margin: 0, fontSize: 'clamp(1.8rem, 3vw, 2.6rem)', letterSpacing: '-0.04em' }}>Part of the TriMerge HR team?</h2>
            <p style={{ maxWidth: '38rem', margin: '0.9rem auto 0', color: 'rgba(255,255,255,0.82)', lineHeight: 1.7 }}>
              TriMerge recruiter accounts are created by invitation. Sign in with your account, or contact our team if you need access.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.85rem', marginTop: '1.5rem' }}>
              <Link href="/login" className="tp-btn-primary">
                Recruiter login
              </Link>
              <a href="mailto:careers@trimergeconsulting.com?subject=Recruiter%20access" className="tp-btn-ghost" style={{ color: 'white', borderColor: 'rgba(255,255,255,0.2)' }}>
                Request access
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
