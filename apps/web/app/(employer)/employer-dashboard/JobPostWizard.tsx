"use client";
// Job-post wizard: one question per screen, guided flow
// requested by TriMerge, plus a U.S. citizenship requirement and screening questions.
// Flow: Start → Title → Location type → Location → Hires → Timeframe → Job type → Pay
//       → Benefits → Description → Screening → Review (settings + preview) → Confirm.
// Author: Ryan Naidji

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { RichTextArea } from '@/app/components/ui/RichTextArea';
import { JOB_DEPARTMENTS, departmentLabel } from '@/app/util/departments';
import { US_STATES } from '@/app/util/locationOptions';
import { checkInclusiveLanguage, draftJobDescription } from '@/app/util/jobDescriptionAssistant';
import {
  BENEFIT_OPTIONS, EXPERIENCE_LEVEL_OPTIONS, HIRING_TIMEFRAME_OPTIONS, JOB_TYPE_OPTIONS, LOCATION_TYPE_OPTIONS,
  PAY_DISPLAY_OPTIONS, PAY_RATE_OPTIONS, formatPay, labelOf,
} from '@/app/util/jobPostOptions';
import { useCreateJob } from '@/hooks/useCreateJob';
import { useUpdateJob } from '@/hooks/useUpdateJob';

const QUESTION_GROUPS = [
  { title: 'Work Authorization', questions: [
    { id: 'workAuthUS', label: 'Are you legally authorized to work in the United States?', hint: 'Yes / No' },
    { id: 'sponsorship', label: 'Will you now or in the future require employer sponsorship for employment?', hint: 'Yes / No' },
  ] },
  { title: 'Availability', questions: [
    { id: 'startDate', label: 'Earliest Available Start Date', hint: 'Date picker' },
    { id: 'travel', label: 'Are you willing to travel?', hint: 'Yes / No — if yes, % up to 10 / 25 / 50 / 75 / 100' },
  ] },
  { title: 'Security', questions: [
    { id: 'backgroundCheck', label: 'Are you able to successfully complete a background investigation if required?', hint: 'Yes / No' },
    { id: 'securityClearance', label: 'Do you currently possess an active security clearance?', hint: 'None / Public Trust / Secret / Top Secret / TS/SCI' },
  ] },
  { title: 'Experience', questions: [
    { id: 'yearsOfExperience', label: 'Years of Experience', hint: 'Number input' },
    { id: 'education', label: 'Highest Level of Education', hint: 'Dropdown' },
    { id: 'certifications', label: 'Certifications', hint: 'Text field' },
  ] },
  { title: 'Government Contract', questions: [
    { id: 'willingOnsite', label: 'Are you willing to work onsite if required?', hint: 'Yes / No' },
    { id: 'willingRelocate', label: 'Are you willing to relocate?', hint: 'Yes / No' },
    { id: 'essentialFunctions', label: 'Are you able to perform the essential functions of this position with or without reasonable accommodation?', hint: 'Yes / No' },
  ] },
  { title: 'Voluntary Self-Identification (not used in hiring decisions)', questions: [
    { id: 'veteranStatus', label: 'Protected Veteran Status', hint: 'I identify as a protected veteran / I am not a protected veteran / I choose not to answer' },
  ] },
];
const ALL_QUESTIONS = QUESTION_GROUPS.flatMap((g) => g.questions);

// ---------------------------------------------------------------------------
// Form model
// ---------------------------------------------------------------------------

export type WizardJob = {
  id?: number | string;
  _id?: string;
  title?: string;
  department?: string;
  location?: string;
  status?: string;
  description?: string;
  requirements?: string;
  employmentType?: string;
  salaryMin?: number;
  salaryMax?: number;
  skills?: string[];
  benefits?: string[];
  locationType?: string;
  residencyRequired?: boolean;
  usCitizenRequired?: boolean;
  numberOfHires?: number;
  hiringTimeframe?: string;
  experienceLevel?: string | null;
  payDisplay?: string;
  payRate?: string;
  screeningQuestions?: string[];
  applicationSettings?: Partial<Settings>;
};

type Settings = {
  method: 'PLATFORM' | 'EMAIL';
  email: string;
  resume: 'REQUIRED' | 'OPTIONAL';
  updatesEmail: string;
  accommodationsContact: string;
  fairChance: boolean;
  backgroundCheck: boolean;
};

type Form = {
  title: string;
  department: string;
  locationType: string;
  state: string;
  city: string;
  residencyRequired: boolean | null;
  usCitizenRequired: boolean | null;
  numberOfHires: string;
  hiringTimeframe: string;
  employmentType: string;
  experienceLevel: string;
  payDisplay: string;
  payMin: string;
  payMax: string;
  payRate: string;
  benefits: string[];
  positionSummary: string;
  keyResponsibilities: string;
  minQualifications: string;
  preferredQualifications: string;
  skills: string;
  screeningQuestions: string[];
  status: string;
  settings: Settings;
};

const emptyForm = (): Form => ({
  title: '', department: 'ENGINEERING', locationType: '', state: '', city: '',
  residencyRequired: null, usCitizenRequired: null, numberOfHires: '1', hiringTimeframe: '',
  employmentType: '', experienceLevel: '', payDisplay: 'RANGE', payMin: '', payMax: '', payRate: 'HOUR', benefits: [],
  positionSummary: '', keyResponsibilities: '', minQualifications: '', preferredQualifications: '',
  skills: '', screeningQuestions: [], status: 'OPEN',
  settings: { method: 'PLATFORM', email: '', resume: 'OPTIONAL', updatesEmail: '', accommodationsContact: '', fairChance: false, backgroundCheck: false },
});

// Description/requirements are stored as one text each, with section markers.
const parseSection = (text: string, marker: string) => {
  const idx = text.indexOf(marker);
  if (idx === -1) return '';
  const start = idx + marker.length;
  const next = text.indexOf('[', start);
  return (next === -1 ? text.slice(start) : text.slice(start, next)).trim();
};

const formFromJob = (job: WizardJob): Form => {
  const base = emptyForm();
  const desc = job.description ?? '';
  const req = job.requirements ?? '';
  const k = desc.indexOf('[KEY RESPONSIBILITIES]');
  // Location is stored as "City, State, United States" or "Remote, United States"
  const parts = (job.location ?? '').split(',').map((s) => s.trim()).filter((p) => p && p !== 'United States');
  const stateName = parts.find((p) => US_STATES.some((s) => s.name === p)) ?? '';
  const city = parts.find((p) => p !== stateName && p !== 'Remote') ?? '';
  const payDisplay = job.payDisplay ?? (job.salaryMin != null && job.salaryMax != null ? 'RANGE' : job.salaryMax != null ? 'MAXIMUM' : 'STARTING');
  const qs = job.screeningQuestions ?? (job as { applicationQuestions?: string[] }).applicationQuestions ?? [];
  return {
    ...base,
    title: job.title ?? '',
    department: job.department ?? base.department,
    locationType: job.locationType ?? '',
    state: stateName,
    city,
    residencyRequired: job.residencyRequired ?? null,
    usCitizenRequired: job.usCitizenRequired ?? null,
    numberOfHires: job.numberOfHires != null ? String(job.numberOfHires) : '1',
    hiringTimeframe: job.hiringTimeframe ?? '',
    employmentType: job.employmentType ?? '',
    experienceLevel: job.experienceLevel ?? '',
    payDisplay,
    payMin: job.salaryMin != null ? String(job.salaryMin) : '',
    payMax: job.salaryMax != null ? String(job.salaryMax) : '',
    payRate: job.payRate ?? 'YEAR',
    benefits: (job.benefits ?? []).filter((b) => BENEFIT_OPTIONS.includes(b)),
    positionSummary: k === -1 ? desc : desc.slice(0, k).trim(),
    keyResponsibilities: parseSection(desc, '[KEY RESPONSIBILITIES]'),
    minQualifications: parseSection(req, '[MINIMUM QUALIFICATIONS]'),
    preferredQualifications: parseSection(req, '[PREFERRED QUALIFICATIONS]'),
    skills: (job.skills ?? []).join(', '),
    screeningQuestions: qs.filter((q) => ALL_QUESTIONS.some((a) => a.id === q)),
    status: job.status ?? 'OPEN',
    settings: { ...base.settings, ...(job.applicationSettings ?? {}) } as Settings,
  };
};

const locationString = (f: Form) => {
  if (f.locationType === 'REMOTE') {
    return f.residencyRequired && f.state ? `Remote, ${f.state}, United States` : 'Remote, United States';
  }
  return [f.city, f.state, 'United States'].filter(Boolean).join(', ');
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const card: React.CSSProperties = { background: 'white', borderRadius: '20px', padding: '2rem', border: '1px solid rgba(148,163,184,0.15)', boxShadow: '0 4px 24px -8px rgba(15,23,42,0.07)' };
const h2: React.CSSProperties = { margin: '0 0 0.35rem', fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.03em' };
const sub: React.CSSProperties = { margin: '0 0 1.5rem', color: '#5b6475', fontSize: '0.92rem' };
const lbl: React.CSSProperties = { display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#5b6475', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.07em' };
const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid rgba(148,163,184,0.35)', fontSize: '1rem', fontFamily: 'inherit', background: 'white' };
const primaryBtn: React.CSSProperties = { padding: '0.7rem 1.5rem', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #0b1f44, #1b3f8b)', color: 'white', fontWeight: 700, fontSize: '0.92rem', cursor: 'pointer' };
const ghostBtn: React.CSSProperties = { padding: '0.7rem 1.35rem', borderRadius: '10px', border: '1px solid rgba(148,163,184,0.35)', background: 'transparent', color: '#475569', fontWeight: 600, fontSize: '0.92rem', cursor: 'pointer' };

/** A radio rendered as a large selectable card (one per line). */
function ChoiceList<T extends string>({ name, options, value, onChange }: {
  name: string;
  options: readonly { value: T; label: string; hint?: string }[];
  value: string;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={name} style={{ display: 'grid', gap: '0.6rem' }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <label key={o.value} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', padding: '0.9rem 1.1rem', borderRadius: '12px', cursor: 'pointer', border: on ? '2px solid #1b3f8b' : '1px solid rgba(148,163,184,0.35)', background: on ? 'rgba(27, 63, 139,0.05)' : 'white' }}>
            <input type="radio" name={name} checked={on} onChange={() => onChange(o.value)} style={{ width: 18, height: 18, accentColor: '#1b3f8b' }} />
            <span>
              <span style={{ display: 'block', fontWeight: on ? 700 : 600, color: '#0f172a' }}>{o.label}</span>
              {o.hint && <span style={{ display: 'block', fontSize: '0.82rem', color: '#5b6475' }}>{o.hint}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

const YES_NO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] as const;
const yn = (v: boolean | null) => (v === null ? '' : v ? 'yes' : 'no');

// ---------------------------------------------------------------------------
// Wizard
// ---------------------------------------------------------------------------

type Props = {
  companyName: string;
  /** Employer's existing jobs, offered as templates on the first screen. */
  previousJobs: WizardJob[];
  /** When set, the wizard edits this job instead of creating a new one. */
  editingJob: WizardJob | null;
  onClose: () => void;
  onSaved: () => void;
};

export default function JobPostWizard({ companyName, previousJobs, editingJob, onClose, onSaved }: Props) {
  const editingId = editingJob ? String(editingJob.id ?? editingJob._id ?? '') : null;
  const [form, setForm] = useState<Form>(() => (editingJob ? formFromJob(editingJob) : emptyForm()));
  const [startMode, setStartMode] = useState<'' | 'TEMPLATE' | 'NEW'>('');
  const [templateId, setTemplateId] = useState('');
  // Choice the form was last built from, so going Back to step 1 does not wipe later edits
  const [appliedStart, setAppliedStart] = useState('');
  const [step, setStep] = useState(editingJob ? 1 : 0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const { createJob, loading: creating, error: createError } = useCreateJob();
  const { updateJob, loading: updating, error: updateError } = useUpdateJob();
  const saving = creating || updating;
  const saveError = createError || updateError;

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((p) => ({ ...p, [key]: value }));
  const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setForm((p) => ({ ...p, settings: { ...p.settings, [key]: value } }));

  const STEPS = useMemo(() => [
    'Get started', 'Job title', 'Location type', 'Location', 'Number of hires', 'Hiring timeframe',
    'Job type', 'Pay', 'Benefits', 'Job description', 'Screening questions', 'Review',
  ], []);
  const REVIEW = STEPS.length - 1;
  const firstStep = editingJob ? 1 : 0;

  const validate = (s: number): string | null => {
    switch (s) {
      case 0:
        if (!startMode) return 'Choose how you would like to post your job.';
        if (startMode === 'TEMPLATE' && !templateId) return 'Select a previous job to use as a template.';
        return null;
      case 1: return form.title.trim() ? null : 'Job title is required.';
      case 2: return form.locationType ? null : 'Select a location type.';
      case 3:
        if (form.locationType !== 'REMOTE' && (!form.state || !form.city.trim())) return 'Enter the city and state for this job.';
        if (form.locationType === 'REMOTE' && form.residencyRequired === null) return 'Tell us whether employees must reside in a specific location.';
        if (form.locationType === 'REMOTE' && form.residencyRequired && !form.state) return 'Select the state employees must reside in.';
        if (form.usCitizenRequired === null) return 'Tell us whether U.S. citizenship is required.';
        return null;
      case 4: {
        const n = Number(form.numberOfHires);
        return Number.isInteger(n) && n >= 1 && n <= 1000 ? null : 'Enter a number of hires of at least 1.';
      }
      case 5: return form.hiringTimeframe ? null : 'Select a hiring timeframe.';
      case 6: return form.employmentType ? null : 'Make a selection.';
      case 7: {
        const min = Number(form.payMin); const max = Number(form.payMax);
        if (form.payDisplay === 'RANGE') {
          if (!form.payMin || !form.payMax) return 'Enter a minimum and a maximum pay.';
          if (min <= 0 || max <= 0) return 'Pay must be greater than 0.';
          if (min > max) return 'The minimum cannot be higher than the maximum.';
        } else if (form.payDisplay === 'MAXIMUM') {
          if (!form.payMax || max <= 0) return 'Enter the maximum pay.';
        } else if (!form.payMin || min <= 0) {
          return 'Enter the pay amount.';
        }
        return null;
      }
      case 9: return form.positionSummary.trim() ? null : 'A job description is required.';
      case 11:
        if (form.settings.method === 'EMAIL' && !/^\S+@\S+\.\S+$/.test(form.settings.email)) return 'Enter a valid email to receive applications.';
        if (form.settings.updatesEmail && !/^\S+@\S+\.\S+$/.test(form.settings.updatesEmail)) return 'Enter a valid email for application updates.';
        return null;
      default: return null;
    }
  };

  const next = () => {
    const err = validate(step);
    if (err) { setStepError(err); return; }
    setStepError(null);
    if (step === 0 && appliedStart !== `${startMode}:${templateId}`) {
      setAppliedStart(`${startMode}:${templateId}`);
      const tpl = previousJobs.find((j) => String(j.id ?? j._id) === templateId);
      // A template copies everything except its status; the new post starts as OPEN.
      setForm(startMode === 'TEMPLATE' && tpl ? { ...formFromJob(tpl), status: 'OPEN' } : emptyForm());
    }
    setStep((s) => Math.min(s + 1, REVIEW));
  };
  const back = () => { setStepError(null); setStep((s) => Math.max(s - 1, firstStep)); };
  const goTo = (s: number) => { setStepError(null); setStep(s); };

  const buildPayload = (status: string) => {
    const desc = [form.positionSummary, form.keyResponsibilities && `[KEY RESPONSIBILITIES]\n${form.keyResponsibilities}`].filter(Boolean);
    const req = [
      form.minQualifications && `[MINIMUM QUALIFICATIONS]\n${form.minQualifications}`,
      form.preferredQualifications && `[PREFERRED QUALIFICATIONS]\n${form.preferredQualifications}`,
    ].filter(Boolean);
    const min = form.payMin ? Number(form.payMin) : undefined;
    const max = form.payMax ? Number(form.payMax) : undefined;
    const pay =
      form.payDisplay === 'RANGE' ? { salaryMin: min, salaryMax: max } :
      form.payDisplay === 'STARTING' ? { salaryMin: min } :
      form.payDisplay === 'MAXIMUM' ? { salaryMax: max } :
      { salaryMin: min, salaryMax: min };
    const s = form.settings;
    return {
      title: form.title.trim() || 'Untitled Draft',
      department: form.department,
      description: desc.join('\n\n') || (status === 'DRAFT' ? 'Draft' : ''),
      requirements: req.join('\n\n'),
      location: form.locationType ? locationString(form) : '',
      skills: form.skills.split(',').map((x) => x.trim()).filter(Boolean),
      status,
      currency: 'USD',
      ...(form.employmentType ? { employmentType: form.employmentType } : { employmentType: 'FULL_TIME' }),
      ...(form.locationType && { locationType: form.locationType }),
      experienceLevel: form.experienceLevel || null,
      ...(form.residencyRequired !== null && { residencyRequired: form.residencyRequired }),
      ...(form.usCitizenRequired !== null && { usCitizenRequired: form.usCitizenRequired }),
      ...(Number(form.numberOfHires) >= 1 && { numberOfHires: Math.floor(Number(form.numberOfHires)) }),
      ...(form.hiringTimeframe && { hiringTimeframe: form.hiringTimeframe }),
      ...((min || max) && { payDisplay: form.payDisplay, payRate: form.payRate, ...pay }),
      benefits: form.benefits,
      screeningQuestions: form.screeningQuestions,
      applicationSettings: {
        method: s.method,
        resume: s.resume,
        fairChance: s.fairChance,
        backgroundCheck: s.backgroundCheck,
        ...(s.method === 'EMAIL' && { email: s.email.trim() }),
        ...(s.updatesEmail.trim() && { updatesEmail: s.updatesEmail.trim() }),
        ...(s.accommodationsContact.trim() && { accommodationsContact: s.accommodationsContact.trim() }),
      },
    };
  };

  const save = async (status: string) => {
    const payload = buildPayload(status);
    const ok = editingId ? await updateJob(editingId, payload) : await createJob(payload);
    if (ok) onSaved();
  };

  const confirm = () => {
    // Re-check every step before publishing (a template may skip some screens' checks).
    for (let s = 1; s <= REVIEW; s++) {
      const err = validate(s);
      if (err) { setStepError(err); setStep(s); return; }
    }
    void save(editingJob && form.status !== 'DRAFT' ? form.status : 'OPEN');
  };

  const payLine = formatPay(form.payDisplay, form.payMin, form.payMax, form.payRate);
  const locationTypeLabel = labelOf(LOCATION_TYPE_OPTIONS, form.locationType);
  const previewLocation = form.locationType === 'REMOTE'
    ? 'Remote'
    : [form.city, US_STATES.find((s) => s.name === form.state)?.code].filter(Boolean).join(', ');
  const s = form.settings;

  const reviewRows: { label: string; value: React.ReactNode; step: number }[] = [
    { label: 'Job title', value: form.title || '—', step: 1 },
    { label: 'Company for this job', value: companyName, step: -1 },
    { label: 'Department', value: departmentLabel(form.department), step: 1 },
    { label: 'Number of openings', value: form.numberOfHires, step: 4 },
    { label: 'Country and language', value: 'United States, English', step: -1 },
    { label: 'Location', value: `${locationTypeLabel}${form.locationType ? ` · ${locationString(form)}` : ''}`, step: 3 },
    { label: 'U.S. citizenship', value: form.usCitizenRequired ? 'Required' : 'Not required', step: 3 },
    { label: 'Job type', value: labelOf(JOB_TYPE_OPTIONS, form.employmentType), step: 6 },
    { label: 'Experience level', value: labelOf(EXPERIENCE_LEVEL_OPTIONS, form.experienceLevel) || '—', step: 6 },
    { label: 'Pay', value: payLine || '—', step: 7 },
    { label: 'Benefits', value: form.benefits.length ? form.benefits.join(', ') : 'None selected', step: 8 },
    { label: 'Job description', value: form.positionSummary ? <span className="rte-display" dangerouslySetInnerHTML={{ __html: form.positionSummary }} /> : '—', step: 9 },
    { label: 'Screening questions', value: form.screeningQuestions.length ? `${form.screeningQuestions.length} selected` : 'None', step: 10 },
    { label: 'Hiring timeline', value: labelOf(HIRING_TIMEFRAME_OPTIONS, form.hiringTimeframe), step: 5 },
  ];

  const wide = step === 9 || step === 10 || step === REVIEW;

  // Rendered inside the employer portal page (side menu and top bar stay visible)
  return (
    <section className="jc-page" aria-label="Job post form">
      {/* Title row */}
      <div className="jc-top" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
            {editingJob ? (form.status === 'DRAFT' ? 'Finish your job post' : 'Edit job post') : 'Create a job post'}
          </h1>
        </div>
        <button type="button" onClick={() => setShowExitConfirm(true)} style={{ ...ghostBtn, display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
          <X size={14} /> Exit
        </button>
      </div>

      {/* Progress */}
      <div style={{ paddingBottom: '0.5rem' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#475569', marginBottom: '0.4rem' }}>
            <strong style={{ color: '#0f172a' }}>{STEPS[step]}</strong>
            <span>Step {step - firstStep + 1} of {STEPS.length - firstStep}</span>
          </div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((step - firstStep + 1) / (STEPS.length - firstStep)) * 100)} style={{ height: 6, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${((step - firstStep + 1) / (STEPS.length - firstStep)) * 100}%`, background: '#1b3f8b', transition: 'width 0.2s' }} />
          </div>
        </div>
      </div>

      {/* Step content */}
      <div className="jc-content" style={{ padding: '1.5rem 0 2rem', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
        <div style={{ width: '100%', maxWidth: wide ? 900 : 620 }}>

          {step === 0 && (
            <div style={card}>
              <h2 style={h2}>How would you like to post your job? *</h2>
              <p style={sub}>Start from scratch or reuse one of your previous posts.</p>
              <ChoiceList
                name="start-mode"
                value={startMode}
                onChange={setStartMode}
                options={[
                  { value: 'TEMPLATE', label: 'Use a previous job as a template', hint: 'Save time' },
                  { value: 'NEW', label: 'Create a brand new post' },
                ]}
              />
              {startMode === 'TEMPLATE' && (
                <div style={{ marginTop: '1.25rem' }}>
                  <label htmlFor="jp-template" style={lbl}>Previous job</label>
                  {previousJobs.length === 0 ? (
                    <p style={{ margin: 0, color: '#5b6475' }}>You have no previous jobs yet. Create a brand new post instead.</p>
                  ) : (
                    <select id="jp-template" value={templateId} onChange={(e) => setTemplateId(e.target.value)} style={input}>
                      <option value="">Select a job…</option>
                      {previousJobs.map((j) => (
                        <option key={String(j.id ?? j._id)} value={String(j.id ?? j._id)}>
                          {j.title || 'Untitled'}{j.location ? ` · ${j.location}` : ''}{j.status === 'DRAFT' ? ' (draft)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div style={card}>
              <h2 style={h2}>Job title *</h2>
              <p style={sub}>Job post will be in English in the United States.</p>
              <label htmlFor="jp-title" style={lbl}>Job title *</label>
              <input id="jp-title" autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Program Analyst" style={input} />
              <label htmlFor="jp-dept" style={{ ...lbl, marginTop: '1.1rem' }}>Department</label>
              <select id="jp-dept" value={form.department} onChange={(e) => set('department', e.target.value)} style={input}>
                {JOB_DEPARTMENTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
          )}

          {step === 2 && (
            <div style={card}>
              <h2 style={h2}>Location type *</h2>
              <p style={sub}>Which option best describes this job&apos;s location?</p>
              <ChoiceList name="location-type" value={form.locationType} onChange={(v) => set('locationType', v)} options={LOCATION_TYPE_OPTIONS} />
            </div>
          )}

          {step === 3 && (
            <div style={card}>
              <h2 style={h2}>Location *</h2>
              <p style={sub}>Job post will be in the United States.</p>
              <div style={{ display: 'grid', gap: '1.4rem' }}>
                {form.locationType === 'REMOTE' ? (
                  <div>
                    <p style={{ ...lbl, textTransform: 'none', letterSpacing: 0, fontSize: '0.95rem', color: '#0f172a' }}>Are employees required to reside in a specific location?</p>
                    <ChoiceList name="residency" value={yn(form.residencyRequired)} onChange={(v) => set('residencyRequired', v === 'yes')} options={YES_NO} />
                  </div>
                ) : null}
                {(form.locationType !== 'REMOTE' || form.residencyRequired) && (
                  <div style={{ display: 'grid', gridTemplateColumns: form.locationType === 'REMOTE' ? '1fr' : '1fr 1fr', gap: '1rem' }}>
                    {form.locationType !== 'REMOTE' && (
                      <div>
                        <label htmlFor="jp-city" style={lbl}>City *</label>
                        <input id="jp-city" value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="e.g. Miami" style={input} />
                      </div>
                    )}
                    <div>
                      <label htmlFor="jp-state" style={lbl}>State *</label>
                      <select id="jp-state" value={form.state} onChange={(e) => set('state', e.target.value)} style={input}>
                        <option value="">Select a state…</option>
                        {US_STATES.map((st) => <option key={st.code} value={st.name}>{st.name}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                <div>
                  <p style={{ ...lbl, textTransform: 'none', letterSpacing: 0, fontSize: '0.95rem', color: '#0f172a' }}>Is U.S. citizenship required for this position? *</p>
                  <ChoiceList name="us-citizen" value={yn(form.usCitizenRequired)} onChange={(v) => set('usCitizenRequired', v === 'yes')} options={YES_NO} />
                  <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: '#5b6475' }}>
                    If yes, the post shows &ldquo;U.S. citizenship required&rdquo; and every applicant must confirm they are a U.S. citizen.
                    Only require it when the contract or a law calls for it (for example, a security clearance).
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div style={card}>
              <h2 style={h2}>Number of hires *</h2>
              <p style={sub}>How many people do you want to hire for this opening?</p>
              <label htmlFor="jp-hires" style={lbl}>Number of hires *</label>
              <input id="jp-hires" type="number" min={1} max={1000} step={1} value={form.numberOfHires} onChange={(e) => set('numberOfHires', e.target.value)} style={{ ...input, maxWidth: 200 }} />
            </div>
          )}

          {step === 5 && (
            <div style={card}>
              <h2 style={h2}>Hiring timeframe *</h2>
              <p style={sub}>How quickly do you need to hire?</p>
              <ChoiceList name="timeframe" value={form.hiringTimeframe} onChange={(v) => set('hiringTimeframe', v)} options={HIRING_TIMEFRAME_OPTIONS} />
            </div>
          )}

          {step === 6 && (
            <div style={card}>
              <h2 style={h2}>Job type *</h2>
              <p style={sub}>Select the type that best describes this position.</p>
              <ChoiceList name="job-type" value={form.employmentType} onChange={(v) => set('employmentType', v)} options={JOB_TYPE_OPTIONS} />
              <h2 style={{ ...h2, marginTop: '1.5rem' }}>Experience level</h2>
              <p style={sub}>Optional. Candidates can filter jobs by it.</p>
              <ChoiceList name="experience-level" value={form.experienceLevel} onChange={(v) => set('experienceLevel', v)} options={EXPERIENCE_LEVEL_OPTIONS} />
            </div>
          )}

          {step === 7 && (
            <div style={card}>
              <h2 style={h2}>Pay *</h2>
              <p style={sub}>Enter the pay for this job. Check your local minimum wage.</p>
              <div style={{ display: 'grid', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label htmlFor="jp-paydisplay" style={lbl}>Show pay by</label>
                    <select id="jp-paydisplay" value={form.payDisplay} onChange={(e) => set('payDisplay', e.target.value)} style={input}>
                      {PAY_DISPLAY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="jp-rate" style={lbl}>Rate</label>
                    <select id="jp-rate" value={form.payRate} onChange={(e) => set('payRate', e.target.value)} style={input}>
                      {PAY_RATE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: form.payDisplay === 'RANGE' ? '1fr 1fr' : '1fr', gap: '1rem' }}>
                  {form.payDisplay !== 'MAXIMUM' && (
                    <div>
                      <label htmlFor="jp-paymin" style={lbl}>{form.payDisplay === 'RANGE' ? 'Minimum' : form.payDisplay === 'STARTING' ? 'Starting amount' : 'Amount'} ($)</label>
                      <input id="jp-paymin" type="number" min={0} step="0.01" value={form.payMin} onChange={(e) => set('payMin', e.target.value)} placeholder="e.g. 28.44" style={input} />
                    </div>
                  )}
                  {(form.payDisplay === 'RANGE' || form.payDisplay === 'MAXIMUM') && (
                    <div>
                      <label htmlFor="jp-paymax" style={lbl}>Maximum ($)</label>
                      <input id="jp-paymax" type="number" min={0} step="0.01" value={form.payMax} onChange={(e) => set('payMax', e.target.value)} placeholder="e.g. 34.25" style={input} />
                    </div>
                  )}
                </div>
                {payLine && <p style={{ margin: 0, color: '#475569', fontSize: '0.88rem' }}>Shown to candidates as: <strong>{payLine}</strong></p>}
              </div>
            </div>
          )}

          {step === 8 && (
            <div style={card}>
              <h2 style={h2}>Benefits</h2>
              <p style={sub}>Select the benefits offered with this job. They are shown on the post.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                {BENEFIT_OPTIONS.map((b) => {
                  const on = form.benefits.includes(b);
                  return (
                    <button key={b} type="button" aria-pressed={on}
                      onClick={() => set('benefits', on ? form.benefits.filter((x) => x !== b) : [...form.benefits, b])}
                      style={{ padding: '0.5rem 0.95rem', borderRadius: 999, cursor: 'pointer', fontSize: '0.88rem', fontWeight: on ? 700 : 500, border: on ? '2px solid #1b3f8b' : '1px solid rgba(148,163,184,0.45)', background: on ? 'rgba(27, 63, 139,0.07)' : 'white', color: on ? '#1b3f8b' : '#334155' }}>
                      {on ? '✓ ' : '+ '}{b}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 9 && (
            <div style={card}>
              <h2 style={h2}>Job description *</h2>
              <p style={sub}>Describe the responsibilities, skills and credentials. Use the toolbar to format.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', padding: '0.9rem 1rem', borderRadius: 12, background: '#eff6ff', border: '1px solid #bfdbfe' }}>
                <button type="button" className="tp-btn-secondary" style={{ padding: '0.55rem 1rem' }}
                  onClick={() => {
                    const draft = draftJobDescription({ title: form.title, department: form.department, employmentType: form.employmentType, workArrangement: form.locationType });
                    setForm((p) => ({
                      ...p,
                      positionSummary: p.positionSummary || draft.positionSummary,
                      keyResponsibilities: p.keyResponsibilities || draft.keyResponsibilities,
                      minQualifications: p.minQualifications || draft.minQualifications,
                      preferredQualifications: p.preferredQualifications || draft.preferredQualifications,
                    }));
                  }}>
                  Improve your job description
                </button>
                <span style={{ color: '#102b63', fontSize: '0.85rem', flex: 1, minWidth: 220 }}>
                  Fills empty sections with a starting draft based on the job title. You can edit or replace it; you are responsible for its accuracy.
                </span>
              </div>
              {(() => {
                const issues = checkInclusiveLanguage([form.title, form.positionSummary, form.keyResponsibilities, form.minQualifications, form.preferredQualifications].join(' '));
                return issues.length > 0 ? (
                  <div role="status" style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '0.85rem 1rem', marginBottom: '1.25rem', color: '#78350f', fontSize: '0.9rem' }}>
                    <strong>Inclusive language check</strong>
                    <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem' }}>
                      {issues.map((it) => <li key={it.term}>&ldquo;{it.term}&rdquo;: {it.reason}. Consider: {it.suggestion}.</li>)}
                    </ul>
                  </div>
                ) : null;
              })()}
              {([
                ['positionSummary', 'Position summary *', 'Overview of the role, its purpose and how it fits within the team…', 160],
                ['keyResponsibilities', 'Key responsibilities', 'Main duties and day-to-day responsibilities…', 160],
                ['minQualifications', 'Minimum qualifications', 'Required education, years of experience, certifications…', 140],
                ['preferredQualifications', 'Preferred qualifications', 'Nice-to-have skills or background…', 120],
              ] as const).map(([key, label, ph, h]) => (
                <div key={key} style={{ marginBottom: '1.25rem' }}>
                  <span style={lbl}>{label}</span>
                  <RichTextArea value={form[key]} onChange={(html) => set(key, html)} placeholder={ph} minHeight={h} />
                </div>
              ))}
              <label htmlFor="jp-skills" style={lbl}>Skills (comma-separated)</label>
              <input id="jp-skills" value={form.skills} onChange={(e) => set('skills', e.target.value)} placeholder="e.g. Excel, Project management, NIST RMF" style={input} />
            </div>
          )}

          {step === 10 && (
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div style={card}>
                <h2 style={h2}>Screening questions</h2>
                <p style={{ ...sub, margin: 0 }}>Optional. Select the questions candidates should answer when applying.
                  {form.usCitizenRequired && ' The U.S. citizenship question is already added automatically.'}</p>
              </div>
              {QUESTION_GROUPS.map((g) => (
                <fieldset key={g.title} style={{ ...card, padding: '1rem 1.5rem', margin: 0 }}>
                  <legend style={{ ...lbl, padding: '0 0.4rem', marginBottom: 0 }}>{g.title}</legend>
                  {g.questions.map((q) => {
                    const on = form.screeningQuestions.includes(q.id);
                    return (
                      <label key={q.id} style={{ display: 'flex', gap: '0.85rem', padding: '0.6rem 0', cursor: 'pointer' }}>
                        <input type="checkbox" checked={on} style={{ width: 18, height: 18, accentColor: '#1b3f8b', marginTop: 2 }}
                          onChange={(e) => set('screeningQuestions', e.target.checked ? [...form.screeningQuestions, q.id] : form.screeningQuestions.filter((x) => x !== q.id))} />
                        <span>
                          <span style={{ display: 'block', color: '#0f172a', fontWeight: on ? 600 : 400 }}>{q.label}</span>
                          <span style={{ display: 'block', color: '#5b6475', fontSize: '0.78rem' }}>{q.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              ))}
            </div>
          )}

          {step === REVIEW && (
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <h2 style={h2}>Review</h2>
                  <p style={{ ...sub, margin: 0 }}>Check the details and settings, then confirm to publish.</p>
                </div>
                <button type="button" onClick={() => setShowPreview(true)} style={ghostBtn}>Preview</button>
              </div>

              <section style={card} aria-labelledby="jp-review-details">
                <h3 id="jp-review-details" style={{ ...lbl, fontSize: '0.85rem', marginBottom: '1rem' }}>Job details</h3>
                <dl style={{ margin: 0, display: 'grid', gap: '0.75rem' }}>
                  {reviewRows.map((r) => (
                    <div key={r.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 200px) 1fr auto', gap: '1rem', alignItems: 'start', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem' }}>
                      <dt style={{ fontWeight: 600, color: '#5b6475', fontSize: '0.88rem' }}>{r.label}</dt>
                      <dd style={{ margin: 0, color: '#0f172a', fontSize: '0.9rem', minWidth: 0, maxHeight: '8rem', overflowY: 'auto' }}>{r.value}</dd>
                      {r.step >= 0
                        ? <button type="button" onClick={() => goTo(r.step)} aria-label={`Edit ${r.label}`} style={{ background: 'none', border: 'none', color: '#1b3f8b', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem' }}>Edit</button>
                        : <span />}
                    </div>
                  ))}
                </dl>
              </section>

              <section style={card} aria-labelledby="jp-review-settings">
                <h3 id="jp-review-settings" style={{ ...lbl, fontSize: '0.85rem', marginBottom: '1rem' }}>Settings</h3>
                <div style={{ display: 'grid', gap: '1.25rem' }}>
                  <div>
                    <label htmlFor="jp-method" style={lbl}>Application method</label>
                    <select id="jp-method" value={s.method} onChange={(e) => setSetting('method', e.target.value as Settings['method'])} style={input}>
                      <option value="PLATFORM">Apply on TriMergePRO Careers</option>
                      <option value="EMAIL">Receive applications by email</option>
                    </select>
                    {s.method === 'EMAIL' && (
                      <input aria-label="Application email" type="email" value={s.email} onChange={(e) => setSetting('email', e.target.value)} placeholder="careers@company.com" style={{ ...input, marginTop: '0.6rem' }} />
                    )}
                  </div>
                  {s.method === 'PLATFORM' && (
                    <div>
                      <label htmlFor="jp-resume" style={lbl}>Require resume</label>
                      <select id="jp-resume" value={s.resume} onChange={(e) => setSetting('resume', e.target.value as Settings['resume'])} style={input}>
                        <option value="REQUIRED">Yes, require a resume</option>
                        <option value="OPTIONAL">No, make it optional</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label htmlFor="jp-updates" style={lbl}>Application updates</label>
                    <input id="jp-updates" type="email" value={s.updatesEmail} onChange={(e) => setSetting('updatesEmail', e.target.value)} placeholder="Email for new-application updates (optional)" style={input} />
                  </div>
                  <div>
                    <label htmlFor="jp-accom" style={lbl}>Accommodations requests</label>
                    <input id="jp-accom" value={s.accommodationsContact} onChange={(e) => setSetting('accommodationsContact', e.target.value)} placeholder="Who candidates contact for a reasonable accommodation (optional)" style={input} />
                  </div>
                  {([
                    ['fairChance', 'Fair chance hiring', 'Show that you consider qualified candidates with arrest or conviction records.'],
                    ['backgroundCheck', 'Background check', 'Tell candidates this job requires a background check.'],
                  ] as const).map(([key, title, hint]) => (
                    <label key={key} style={{ display: 'flex', gap: '0.85rem', cursor: 'pointer' }}>
                      <input type="checkbox" checked={s[key]} onChange={(e) => setSetting(key, e.target.checked)} style={{ width: 18, height: 18, accentColor: '#1b3f8b', marginTop: 2 }} />
                      <span>
                        <span style={{ display: 'block', fontWeight: 600, color: '#0f172a' }}>{title}</span>
                        <span style={{ display: 'block', fontSize: '0.82rem', color: '#5b6475' }}>{hint}</span>
                      </span>
                    </label>
                  ))}
                  <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569' }}>
                    <strong>Hiring timeline:</strong> {labelOf(HIRING_TIMEFRAME_OPTIONS, form.hiringTimeframe)}{' '}
                    <button type="button" onClick={() => goTo(5)} style={{ background: 'none', border: 'none', color: '#1b3f8b', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Edit</button>
                  </p>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Footer navigation */}
      {/* Sticks to the bottom of the window while the step scrolls */}
      <div className="jc-footer" style={{ position: 'sticky', bottom: 0, zIndex: 5, background: '#f8fafc', display: 'flex', alignItems: 'center', padding: '0.9rem 0', borderTop: '1px solid rgba(148,163,184,0.25)', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span role="alert" style={{ color: '#b91c1c', fontWeight: 600, fontSize: '0.85rem', flex: 1 }}>{stepError || saveError || ''}</span>
        {step > firstStep && <button type="button" onClick={back} style={ghostBtn}>← Back</button>}
        {step < REVIEW
          ? <button type="button" onClick={next} style={primaryBtn}>Continue →</button>
          : <button type="button" onClick={confirm} disabled={saving} style={{ ...primaryBtn, cursor: saving ? 'not-allowed' : 'pointer' }}>
              {saving ? 'Saving…' : editingJob && form.status !== 'DRAFT' ? 'Save changes →' : 'Confirm →'}
            </button>}
      </div>

      {/* Preview */}
      {showPreview && (
        <div role="dialog" aria-modal="true" aria-label="Job post preview" style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2100, padding: '1rem' }}>
          <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(2,6,23,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.5rem', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, background: 'white' }}>
              <div>
                <strong style={{ color: '#0f172a' }}>Job post preview</strong>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#5b6475' }}>The live post people view may look slightly different.</p>
              </div>
              <button type="button" onClick={() => setShowPreview(false)} style={ghostBtn}>Close preview</button>
            </div>
            <div style={{ padding: '1.5rem' }}>
              <h2 style={{ ...h2, fontSize: '1.5rem' }}>{form.title || 'Untitled job'}</h2>
              <p style={{ margin: '0 0 1rem', color: '#475569' }}>{companyName}{previewLocation ? ` – ${previewLocation}` : ''}</p>
              {form.usCitizenRequired && (
                <p style={{ display: 'inline-block', margin: '0 0 1rem', padding: '0.3rem 0.7rem', borderRadius: 999, background: '#fef3c7', color: '#92400e', fontWeight: 700, fontSize: '0.82rem' }}>U.S. citizenship required</p>
              )}
              <div className="rte-display" style={{ color: '#0f172a', lineHeight: 1.6 }} dangerouslySetInnerHTML={{ __html: form.positionSummary || '' }} />
              {form.keyResponsibilities && <><h3 style={{ marginTop: '1.25rem' }}>Key responsibilities</h3><div className="rte-display" dangerouslySetInnerHTML={{ __html: form.keyResponsibilities }} /></>}
              {form.minQualifications && <><h3 style={{ marginTop: '1.25rem' }}>Minimum qualifications</h3><div className="rte-display" dangerouslySetInnerHTML={{ __html: form.minQualifications }} /></>}
              {form.preferredQualifications && <><h3 style={{ marginTop: '1.25rem' }}>Preferred qualifications</h3><div className="rte-display" dangerouslySetInnerHTML={{ __html: form.preferredQualifications }} /></>}
              <div style={{ marginTop: '1.25rem', display: 'grid', gap: '0.35rem', color: '#0f172a' }}>
                <p style={{ margin: 0 }}>Job type: {labelOf(JOB_TYPE_OPTIONS, form.employmentType)}</p>
                {form.experienceLevel && <p style={{ margin: 0 }}>Experience level: {labelOf(EXPERIENCE_LEVEL_OPTIONS, form.experienceLevel)}</p>}
                {payLine && <p style={{ margin: 0 }}>Pay: {payLine}</p>}
                {form.benefits.length > 0 && <p style={{ margin: 0 }}>Benefits: {form.benefits.join(', ')}</p>}
                <p style={{ margin: 0 }}>Work Location: {locationTypeLabel}</p>
                {s.backgroundCheck && <p style={{ margin: 0 }}>This position requires a background check.</p>}
                {s.fairChance && <p style={{ margin: 0 }}>We consider qualified applicants with arrest or conviction records (fair chance hiring).</p>}
                {s.accommodationsContact && <p style={{ margin: 0 }}>Accommodation requests: {s.accommodationsContact}</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Exit confirmation */}
      {showExitConfirm && (
        <div role="dialog" aria-modal="true" aria-label="Exit job posting" style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2100, padding: '1rem' }}>
          <div style={{ background: 'white', borderRadius: 20, padding: '2rem', maxWidth: 400, width: '100%' }}>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>{editingJob ? 'Save changes?' : 'Exit job posting?'}</h3>
            <p style={{ margin: '0 0 1.5rem', color: '#5b6475', lineHeight: 1.6 }}>
              {editingJob ? 'Save your changes or discard them to exit.' : 'Save your progress as a draft to continue later, or discard to exit without saving.'}
            </p>
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {(step > 0 || editingJob) && (
                <button type="button" disabled={saving} style={primaryBtn}
                  onClick={() => void save(editingJob && form.status !== 'DRAFT' ? form.status : 'DRAFT')}>
                  {saving ? 'Saving…' : editingJob && form.status !== 'DRAFT' ? 'Save changes' : 'Save as draft'}
                </button>
              )}
              <button type="button" onClick={onClose} style={{ ...ghostBtn, color: '#dc2626', borderColor: 'rgba(220,38,38,0.3)' }}>Discard</button>
              <button type="button" onClick={() => setShowExitConfirm(false)} style={ghostBtn}>Keep editing</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
