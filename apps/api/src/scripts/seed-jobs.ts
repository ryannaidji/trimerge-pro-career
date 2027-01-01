// Replace every job with 10 realistic TriMerge postings (docs/sample-jobs.md).
// Deleting a job also deletes its applications, bookmarks and AI scores (foreign keys cascade),
// so the script refuses to run without --replace.
// Usage:
//   Docker: docker compose exec api node dist/scripts/seed-jobs.js --replace
//   local:  npx ts-node-dev --transpile-only src/scripts/seed-jobs.ts --replace
//   Owner:  SEED_EMPLOYER_EMAIL=recruiter@x.com (default demo.employer@trimerge.local)
// Author: Ryan Naidji
import { eq, sql } from 'drizzle-orm';
import { env } from '../config/env';
import { closeDatabase, connectDatabase, db } from '../db/client';
import { jobs, users } from '../db/schema';
import { geoColumns } from '../modules/jobs/job.service';

const EEO = '<p>TriMerge Consulting Group, P.A. is an Equal Opportunity Employer.</p>';
const ul = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

type Seed = Partial<typeof jobs.$inferInsert> & {
  title: string;
  location: string;
  daysAgo: number;
  summary: string;
  responsibilities: string[];
  qualifications: string[];
  preferred?: string[];
  extra?: string;
};

const SEEDS: Seed[] = [
  {
    // Provided by TriMerge (wording kept; the "To Apply" email lines are replaced by the Apply button)
    title: 'Functional Analyst – Senior',
    location: 'Dayton, OH',
    daysAgo: 1,
    department: 'TECHNOLOGY',
    employmentType: 'FULL_TIME',
    locationType: 'IN_PERSON',
    experienceLevel: 'SENIOR',
    usCitizenRequired: true,
    skills: ['Requirements Management', 'PRPS', 'SAP', 'Oracle ERP', 'User Acceptance Testing', 'SQL', 'Microsoft Excel'],
    benefits: ['Health insurance', 'Dental insurance', 'Vision insurance', '401(k)', 'Paid time off'],
    summary:
      '<p><strong>Program:</strong> U.S. Air Force Purchase Request Processing System (PRPS) Support</p>' +
      '<p>TriMerge Consulting Group, P.A. is seeking a qualified Functional Analyst – Senior to support the U.S. Air Force Purchase Request Processing System (PRPS) program in Dayton, Ohio.</p>' +
      '<p>This is a full-time, onsite position supporting a mission-focused Federal technology environment.</p>' +
      '<p>The Functional Analyst will support business and system requirements, requirements documentation and management, testing and validation, stakeholder coordination, and related functional activities supporting procurement, logistics, supply-chain, and enterprise systems.</p>',
    responsibilities: [
      'Develop, document, manage, and track system and business requirements.',
      'Participate in requirements review and approval processes.',
      'Develop problem statements, business requirements, functional requirements, acceptance criteria, test steps, and supporting documentation.',
      'Support requirements elaboration and change-management activities.',
      'Participate in functional review meetings, technical meetings, and stakeholder discussions.',
      'Support software and system testing, including test planning, execution, defect identification, tracking, retesting, and validation.',
      'Assist with User Acceptance Testing (UAT) and other functional testing activities.',
      'Document meeting decisions, action items, requirements, and system issues.',
      'Work with Government, technical, functional, procurement, logistics, and other stakeholders.',
      'Support training and user documentation as required.',
      'Use data and analytical tools to support functional analysis and reporting.',
    ],
    qualifications: [
      'U.S. citizenship is required.',
      "Bachelor's degree in Information Technology, Business Administration, Supply Chain Management, or a related field.",
      'At least three years of experience developing, managing/tracking, and participating in the approval of system requirements using PRPS or a similar procurement, logistics, supply-chain, or ERP system.',
      'Ability to work full-time onsite in Dayton, Ohio.',
      'Ability to satisfy applicable Government background investigation, credentialing, system-access, and security requirements.',
    ],
    preferred: [
      'PRPS or similar procurement and logistics systems.',
      'SAP, Oracle, or comparable ERP platforms.',
      'Requirements documentation and functional specifications.',
      'Procurement, logistics, supply chain, or purchasing processes.',
      'Software testing and User Acceptance Testing (UAT).',
      'Requirements traceability and change management.',
      'Defect identification, tracking, and resolution.',
      'SQL and Microsoft Excel.',
      'Data validation and reporting.',
      'Cross-functional stakeholder meetings.',
      'Government or Department of Defense environments.',
    ],
    extra:
      "<p><strong>What we're looking for:</strong> We are particularly interested in candidates who can demonstrate that they have personally taken requirements through the lifecycle—from identifying and documenting a business or system need through requirements management, review and approval, implementation, testing, and validation. Candidates should be prepared to discuss specific examples of their requirements and systems experience during the interview process.</p>" +
      '<p>Join TriMerge Consulting Group and contribute your functional, technical, and analytical expertise to a mission-focused U.S. Air Force technology program.</p>',
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: false, backgroundCheck: true },
  },
  {
    title: 'Cybersecurity Analyst (RMF)',
    location: 'Arlington, VA',
    daysAgo: 2,
    department: 'TECHNOLOGY',
    employmentType: 'FULL_TIME',
    locationType: 'HYBRID',
    experienceLevel: 'MID',
    usCitizenRequired: true,
    salaryMin: 105000, salaryMax: 125000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['RMF', 'NIST SP 800-53', 'eMASS', 'Vulnerability Management', 'STIGs'],
    benefits: ['Health insurance', 'Dental insurance', 'Vision insurance', '401(k) matching', 'Paid time off', 'Professional development assistance'],
    summary: '<p>TriMerge is hiring a Cybersecurity Analyst to support Risk Management Framework (RMF) activities for a Department of Defense customer. You will help keep systems authorized and secure, working with system owners, engineers and the customer’s security team.</p>',
    responsibilities: [
      'Prepare and maintain RMF authorization packages (SSP, SAR, POA&amp;M) in eMASS.',
      'Assess security controls against NIST SP 800-53 and track findings to closure.',
      'Review vulnerability scans and STIG results and coordinate remediation.',
      'Support continuous monitoring and annual security reviews.',
    ],
    qualifications: [
      'U.S. citizenship and an active Secret clearance.',
      'Three or more years of RMF or Information Assurance experience.',
      'DoD 8140 compliant certification (Security+ or higher).',
    ],
    preferred: ['CISSP or CASP+.', 'Experience with ACAS / Tenable and SCAP tools.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: false, backgroundCheck: true },
  },
  {
    title: 'Grants Accountant',
    location: 'Tallahassee, FL',
    daysAgo: 3,
    department: 'FINANCE',
    employmentType: 'FULL_TIME',
    locationType: 'HYBRID',
    experienceLevel: 'MID',
    salaryMin: 62000, salaryMax: 75000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['Grants Management', 'GAAP', '2 CFR 200', 'Reconciliations', 'Microsoft Excel'],
    benefits: ['Health insurance', 'Dental insurance', '401(k)', 'Paid time off', 'Flexible schedule'],
    summary: '<p>Support a Florida state agency client with the accounting and reporting of federal and state grants. You will keep grant budgets accurate, prepare draw-downs and help the client stay audit-ready.</p>',
    responsibilities: [
      'Prepare grant draw-down requests, reimbursements and financial reports.',
      'Reconcile grant expenditures to the general ledger each month.',
      'Monitor budgets and flag variances to program managers.',
      'Support single audits and respond to auditor requests.',
    ],
    qualifications: [
      "Bachelor's degree in Accounting or Finance.",
      'Two or more years of governmental or grant accounting.',
      'Working knowledge of 2 CFR 200 (Uniform Guidance).',
    ],
    preferred: ['CPA or progress toward a CPA.', 'Experience with Florida PALM or another state ERP.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: true, backgroundCheck: true },
  },
  {
    title: 'Administrative Assistant',
    location: 'Tampa, FL',
    daysAgo: 4,
    department: 'ADMINISTRATION',
    employmentType: 'PART_TIME',
    locationType: 'IN_PERSON',
    experienceLevel: 'NO_EXPERIENCE',
    salaryMin: 18, salaryMax: 21, payRate: 'HOUR', payDisplay: 'RANGE',
    skills: ['Microsoft Office', 'Scheduling', 'Customer Service', 'Data Entry'],
    benefits: ['Paid time off', 'Flexible schedule', 'Employee assistance program'],
    summary: '<p>Join our Tampa office part time (about 25 hours a week) and keep the team organized: calendars, documents, visitors and day-to-day office tasks. Training is provided.</p>',
    responsibilities: [
      'Greet visitors and answer the main phone line.',
      'Schedule meetings and keep shared calendars up to date.',
      'Prepare, format and file documents.',
      'Order office supplies and track simple expenses.',
    ],
    qualifications: [
      'High school diploma or equivalent.',
      'Comfortable with email, Word and Excel.',
      'Clear, friendly communication.',
    ],
    applicationSettings: { method: 'PLATFORM', resume: 'OPTIONAL', fairChance: true, backgroundCheck: false },
  },
  {
    title: 'Emergency Management Planner',
    location: 'Miami, FL',
    daysAgo: 6,
    department: 'EMERGENCY_MANAGEMENT',
    employmentType: 'FULL_TIME',
    locationType: 'IN_PERSON',
    experienceLevel: 'MID',
    salaryMin: 68000, salaryMax: 82000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['FEMA Public Assistance', 'HSEEP', 'ICS / NIMS', 'Continuity Planning'],
    benefits: ['Health insurance', 'Dental insurance', 'Vision insurance', '401(k)', 'Paid time off'],
    summary: '<p>Help a South Florida county prepare for and recover from hurricanes and other disasters. You will write and update plans, run exercises and support activations of the Emergency Operations Center.</p>',
    responsibilities: [
      'Write and update emergency operations, continuity and recovery plans.',
      'Design and run HSEEP-compliant exercises and after-action reports.',
      'Support EOC activations, including during hurricane season.',
      'Coordinate with county departments, state partners and FEMA.',
    ],
    qualifications: [
      "Bachelor's degree in Emergency Management, Public Administration or a related field.",
      'Three or more years of emergency management planning experience.',
      'ICS 100, 200, 700 and 800 certificates.',
      'Able to work extended hours during activations.',
    ],
    preferred: ['Certified Emergency Manager (CEM or FPEM).', 'FEMA Public Assistance experience.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: false, backgroundCheck: true },
  },
  {
    title: 'Procurement Specialist',
    location: 'San Antonio, TX',
    daysAgo: 8,
    department: 'GOVERNMENT',
    employmentType: 'CONTRACT',
    locationType: 'IN_PERSON',
    experienceLevel: 'MID',
    usCitizenRequired: true,
    salaryMin: 38, salaryMax: 45, payRate: 'HOUR', payDisplay: 'RANGE',
    skills: ['FAR / DFARS', 'Acquisition Planning', 'Contract Administration', 'PIEE'],
    benefits: ['Health insurance', 'Paid time off'],
    summary: '<p>Twelve-month contract supporting an Air Force contracting office in San Antonio. You will help buyers move purchase requests from requirement to award.</p>',
    responsibilities: [
      'Review purchase requests and acquisition packages for completeness.',
      'Draft solicitations, evaluation documents and award files.',
      'Track actions in the contract writing system and keep files audit-ready.',
      'Answer vendor questions and support contract modifications.',
    ],
    qualifications: [
      'U.S. citizenship.',
      'Three or more years of federal acquisition experience.',
      'Working knowledge of the FAR and DFARS.',
    ],
    preferred: ['DAWIA / FAC-C certification.', 'Experience with PIEE or CON-IT.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: false, backgroundCheck: true },
  },
  {
    title: 'Data Analyst – Power BI',
    location: 'Remote',
    daysAgo: 9,
    department: 'DATA_ANALYTICS',
    employmentType: 'FULL_TIME',
    locationType: 'REMOTE',
    experienceLevel: 'ENTRY',
    salaryMin: 65000, salaryMax: 78000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['Power BI', 'SQL', 'DAX', 'Microsoft Excel', 'Data Visualization'],
    benefits: ['Health insurance', 'Dental insurance', '401(k)', 'Paid time off', 'Flexible schedule'],
    summary: '<p>Turn program data into clear dashboards for public sector clients. This is a fully remote role open to candidates anywhere in the United States.</p>',
    responsibilities: [
      'Build and maintain Power BI dashboards and reports.',
      'Write SQL queries to clean, join and validate data.',
      'Work with program staff to define the measures they need.',
      'Document data sources and refresh schedules.',
    ],
    qualifications: [
      "Bachelor's degree in a quantitative field, or equivalent experience.",
      'One or more years using SQL and Power BI (internships count).',
      'Able to explain numbers in plain language.',
    ],
    preferred: ['PL-300 (Power BI Data Analyst) certification.', 'Python or R.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: true, backgroundCheck: false },
  },
  {
    title: 'Program Manager – Federal IT',
    location: 'Washington, DC',
    daysAgo: 12,
    department: 'CONSULTING',
    employmentType: 'FULL_TIME',
    locationType: 'HYBRID',
    experienceLevel: 'SENIOR',
    usCitizenRequired: true,
    salaryMin: 135000, salaryMax: 155000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['Program Management', 'PMP', 'Agile', 'Federal Contracting', 'Risk Management'],
    benefits: ['Health insurance', 'Dental insurance', 'Vision insurance', '401(k) matching', 'Paid time off', 'Life insurance'],
    summary: '<p>Lead a federal IT modernization program for a civilian agency. You will own delivery, budget and the customer relationship, and lead a team of about 15 analysts and engineers.</p>',
    responsibilities: [
      'Manage scope, schedule, cost and quality across several project teams.',
      'Serve as the main point of contact for the Contracting Officer’s Representative.',
      'Prepare monthly status reports, financials and risk registers.',
      'Lead hiring, onboarding and performance reviews for the program team.',
    ],
    qualifications: [
      'U.S. citizenship; able to obtain a Public Trust.',
      'Ten or more years of IT experience, including five managing federal programs.',
      'PMP certification.',
    ],
    preferred: ['Experience with Agile at scale (SAFe).', 'Master’s degree.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: false, backgroundCheck: true },
  },
  {
    title: 'Civil Engineer – Infrastructure',
    location: 'Orlando, FL',
    daysAgo: 15,
    department: 'ENGINEERING',
    employmentType: 'FULL_TIME',
    locationType: 'IN_PERSON',
    experienceLevel: 'MID',
    salaryMin: 80000, salaryMax: 95000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['Civil 3D', 'Stormwater Design', 'FDOT Standards', 'Construction Administration'],
    benefits: ['Health insurance', 'Dental insurance', '401(k)', 'Paid time off', 'Tuition reimbursement'],
    summary: '<p>Design and oversee roadway and stormwater projects for municipal clients in Central Florida, from early design through construction.</p>',
    responsibilities: [
      'Prepare roadway, drainage and utility plans in Civil 3D.',
      'Run stormwater calculations and prepare permit applications.',
      'Review contractor submittals and visit sites during construction.',
      'Coordinate with city staff and other consultants.',
    ],
    qualifications: [
      "Bachelor's degree in Civil Engineering.",
      'EI certificate; four or more years of design experience.',
      'Valid driver’s license.',
    ],
    preferred: ['Florida PE license.', 'FDOT project experience.'],
    applicationSettings: { method: 'PLATFORM', resume: 'REQUIRED', fairChance: true, backgroundCheck: false },
  },
  {
    title: 'Health Program Coordinator',
    location: 'Atlanta, GA',
    daysAgo: 20,
    department: 'HEALTHCARE',
    employmentType: 'FULL_TIME',
    locationType: 'IN_PERSON',
    experienceLevel: 'ENTRY',
    salaryMin: 52000, salaryMax: 60000, payRate: 'YEAR', payDisplay: 'RANGE',
    skills: ['Program Coordination', 'Community Outreach', 'Data Tracking', 'Microsoft Excel'],
    benefits: ['Health insurance', 'Dental insurance', 'Vision insurance', 'Paid time off', 'Employee assistance program'],
    summary: '<p>Coordinate a public health outreach program with a Georgia health department client: schedule events, track participation and keep partners informed.</p>',
    responsibilities: [
      'Plan and staff community health events.',
      'Track enrollment and outcomes in program spreadsheets.',
      'Prepare monthly reports for the client.',
      'Keep in touch with clinics, schools and community partners.',
    ],
    qualifications: [
      "Bachelor's degree in Public Health or a related field.",
      'Strong organization and communication skills.',
      'Able to travel locally to events.',
    ],
    preferred: ['Bilingual English / Spanish.', 'Experience with REDCap.'],
    applicationSettings: { method: 'PLATFORM', resume: 'OPTIONAL', fairChance: true, backgroundCheck: true },
  },
];

function toRow(seed: Seed, employerId: string): typeof jobs.$inferInsert {
  const { daysAgo, summary, responsibilities, qualifications, preferred, extra, ...fields } = seed;
  const description = `${summary}\n\n[KEY RESPONSIBILITIES]\n${ul(responsibilities)}`;
  // As in the original postings, the closing notes and the EEO statement come last
  const requirements = `[MINIMUM QUALIFICATIONS]\n${ul(qualifications)}${preferred ? `\n\n[PREFERRED QUALIFICATIONS]\n${ul(preferred)}` : ''}${extra ?? ''}${EEO}`;
  const createdAt = new Date(Date.now() - daysAgo * 86_400_000);
  return {
    numberOfHires: 1,
    ...fields,
    employerId,
    description,
    requirements,
    status: 'OPEN',
    currency: 'USD',
    createdAt,
    updatedAt: createdAt,
    ...geoColumns(seed.location),
  } as typeof jobs.$inferInsert;
}

async function main() {
  if (!process.argv.includes('--replace')) {
    throw new Error('This deletes every job (and its applications). Run again with --replace to confirm.');
  }
  const email = (process.env.SEED_EMPLOYER_EMAIL || 'demo.employer@trimerge.local').toLowerCase();
  await connectDatabase(env.DATABASE_URL);
  const [owner] = await db.select({ id: users.id, accountType: users.accountType }).from(users).where(eq(users.email, email)).limit(1);
  if (!owner || owner.accountType !== 'EMPLOYER') throw new Error(`No recruiter account ${email}`);

  const removed = await db.transaction(async (tx) => {
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(jobs);
    await tx.delete(jobs);
    await tx.insert(jobs).values(SEEDS.map((s) => toRow(s, owner.id)));
    return n;
  });
  console.log(`Removed ${removed} job(s); added ${SEEDS.length} jobs owned by ${email}.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
