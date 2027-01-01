"use client"

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowRight, MapPin, Search } from 'lucide-react'

const careerAreas = [
  {
    title: 'Professional Services',
    sector: 'PROFESSIONAL_SERVICES',
    description: 'Business, financial, and client-facing roles that keep organizations running smoothly.',
    examples: ['Business Analyst', 'Client Services Manager', 'Project Coordinator'],
    image: '/Sector-Images/Professional-Services.png',
  },
  {
    title: 'Government & Public Sector',
    sector: 'GOVERNMENT',
    description: 'Roles supporting federal, state, and local government missions and public programs.',
    examples: ['Contract Specialist', 'Program Analyst', 'Policy Advisor'],
    image: '/Sector-Images/Government-Public-Sector.avif',
  },
  {
    title: 'Technology & Digital Solutions',
    sector: 'TECHNOLOGY',
    description: 'IT, software, and digital transformation roles supporting every industry we serve.',
    examples: ['Software Engineer', 'Systems Administrator', 'IT Support Specialist'],
    image: '/Sector-Images/Technology-Digital-Services.png',
  },
  {
    title: 'Accounting & Finance',
    sector: 'FINANCE',
    description: 'Accounting, audit, and financial management roles for public and private organizations.',
    examples: ['Staff Accountant', 'Financial Analyst', 'Auditor'],
    image: '/Sector-Images/Accounting-Finance.jpg',
  },
  {
    title: 'Engineering & Infrastructure',
    sector: 'ENGINEERING',
    description: 'Civil, mechanical, and infrastructure roles building and maintaining critical systems.',
    examples: ['Civil Engineer', 'Project Engineer', 'Infrastructure Planner'],
    image: '/Sector-Images/Engineering-Infrastructure.jpg',
  },
  {
    title: 'Healthcare',
    sector: 'HEALTHCARE',
    description: 'Clinical and administrative roles supporting patient care and health systems.',
    examples: ['Registered Nurse', 'Healthcare Administrator', 'Clinical Coordinator'],
    image: '/Sector-Images/Healthcare.webp',
  },
  {
    title: 'Emergency Management & Resiliency',
    sector: 'EMERGENCY_MANAGEMENT',
    description: 'Preparedness, response, and resiliency planning roles for agencies and communities.',
    examples: ['Emergency Management Specialist', 'Resiliency Planner', 'Continuity of Operations Analyst'],
    image: '/Sector-Images/Emergency-Management-Resiliency.png',
  },
  {
    title: 'Administrative & Operations',
    sector: 'ADMINISTRATION',
    description: 'Administrative, operations, and support roles that keep teams and offices running.',
    examples: ['Executive Assistant', 'Operations Coordinator', 'Office Manager'],
    image: '/Sector-Images/Administrative-Operations.jpeg',
  },
  {
    title: 'Data & Analytics',
    sector: 'DATA_ANALYTICS',
    description: 'Data analysis, reporting, and business intelligence roles across sectors.',
    examples: ['Data Analyst', 'Business Intelligence Analyst', 'Research Analyst'],
    image: '/Sector-Images/Data-Analytics.jpg',
  },
  {
    title: 'Leadership & Consulting',
    sector: 'CONSULTING',
    description: 'Consulting, strategy, and leadership roles guiding organizations through change.',
    examples: ['Management Consultant', 'Program Director', 'Strategy Advisor'],
    image: '/Sector-Images/Leadership-Consulting.jpg',
  },
  {
    title: 'Human Resources',
    sector: 'HR',
    description: 'Talent acquisition, HR operations, and workforce management roles across every industry we serve.',
    examples: ['HR Generalist', 'Talent Acquisition Specialist', 'Benefits Administrator'],
    image: '/Sector-Images/Human-Resources.jpg',
  },
  {
    title: 'Nonprofit & Community Services',
    sector: 'NONPROFIT',
    description: 'Roles supporting mission-driven organizations, community programs, and social impact initiatives.',
    examples: ['Program Coordinator', 'Grants Administrator', 'Community Outreach Specialist'],
    image: '/Sector-Images/Nonprofit-Community-Services.jpg',
  },
]

const popularSearches = [
  'Accountant',
  'Administrative Assistant',
  'Business Analyst',
  'Civil Engineer',
  'Customer Service',
  'Data Analyst',
  'Executive Assistant',
  'HR Generalist',
  'IT Support Specialist',
  'Program Manager',
  'Project Manager',
  'Registered Nurse',
  'Remote',
  'Software Engineer',
  'Staff Accountant',
  'Systems Administrator',
]

const steps = [
  {
    title: 'Create your profile',
    text: 'Sign up, upload your resume, and tell us about your experience and career goals.',
  },
  {
    title: 'Search and apply',
    text: 'Browse TriMerge openings across every sector we serve and apply in just a few clicks.',
  },
  {
    title: 'Track your applications',
    text: 'Follow your application status and hear from TriMerge recruiters, all in one place.',
  },
]

export default function Home() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchLocation, setSearchLocation] = useState('')

  const onSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (searchQuery.trim()) params.set('q', searchQuery.trim())
    if (searchLocation.trim()) params.set('where', searchLocation.trim())
    router.push(`/browse-jobs${params.toString() ? `?${params.toString()}` : ''}`)
  }

  return (
    <div className="hm-page">
      <section className="bjx-hero hm-hero">
        <div className="tp-container hm-hero-inner">
          <div className="hm-hero-media">
            {/* Full width and shown whole at its own 1200x627 ratio: never cropped */}
            <Image
              src="/Sector-Images/Professionals.jpg"
              alt="Diverse professionals shaking hands and collaborating"
              width={1200}
              height={627}
              priority
              sizes="(min-width: 1180px) 1180px, 100vw"
              className="hm-hero-img"
            />
            <div className="hm-hero-main">
              <h1>Find your next career opportunity</h1>
              <p className="hm-lead">Every role here is a TriMerge opening, and the TriMerge HR team reviews every application.</p>
              <form className="bj-search" role="search" onSubmit={onSearchSubmit}>
                <label className="bj-search-field">
                  <Search size={20} aria-hidden="true" />
                  <span className="sr-only">Role, skill or keyword</span>
                  <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Role, skill or keyword" />
                </label>
                <label className="bj-search-field">
                  <MapPin size={20} aria-hidden="true" />
                  <span className="sr-only">City, state or Remote</span>
                  <input type="text" value={searchLocation} onChange={(e) => setSearchLocation(e.target.value)} placeholder="City, state or Remote" />
                </label>
                <button type="submit" className="tp-btn-primary bj-search-btn">Search</button>
              </form>
              <nav className="hm-popular" aria-label="Popular searches">
                <span className="hm-popular-label">Popular:</span>
                <ul>
                  {popularSearches.map((term) => (
                    <li key={term}><Link href={`/browse-jobs?q=${encodeURIComponent(term)}`}>{term}</Link></li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
        </div>
      </section>

      <div className="tp-backdrop hm-body">
        <div className="tp-container hm-sections">
          <section className="hm-panel" aria-labelledby="hm-how">
            <h2 id="hm-how" className="hm-h2">How it works</h2>
            <ol className="hm-steps">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <span className="hm-step-num" aria-hidden="true">{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="hm-actions">
              <Link href="/join-now" className="tp-btn-primary">Create your profile</Link>
              <Link href="/browse-jobs" className="hm-link">Browse all jobs <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </section>

          <section aria-labelledby="hm-sectors">
            <div className="hm-section-head">
              <h2 id="hm-sectors" className="hm-h2">Explore jobs by sector</h2>
              <p>Opportunities across the sectors TriMerge serves.</p>
            </div>
            <ul className="hm-sectors">
              {careerAreas.map((area) => (
                <li key={area.title}>
                  <Link href={`/browse-jobs?sector=${area.sector}`} className="hm-sector">
                    <span className="hm-sector-img">
                      <Image src={area.image} alt="" fill sizes="64px" style={{ objectFit: 'cover' }} />
                    </span>
                    <span className="hm-sector-text">
                      <span className="hm-sector-title">{area.title}</span>
                      <span className="hm-sector-sub">{area.examples.join(' · ')}</span>
                    </span>
                    <ArrowRight size={18} className="hm-sector-arrow" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="hm-panel hm-about" aria-labelledby="hm-why">
            <div>
              <h2 id="hm-why" className="hm-h2">Why TriMergePRO Careers</h2>
              <p>TriMergePRO Careers is the careers site of TriMerge Consulting Group, P.A., a professional services firm with openings across government, commercial, nonprofit, healthcare, engineering, technology and professional services.</p>
              <p>Your profile is secure, applying takes a few clicks, and you can follow every application in one place.</p>
              <Link href="/join-now" className="hm-link">Create your profile <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
            <Image src="/personal_info.svg" alt="" width={618} height={508} className="hm-about-img" />
          </section>
        </div>
      </div>
    </div>
  )
}
