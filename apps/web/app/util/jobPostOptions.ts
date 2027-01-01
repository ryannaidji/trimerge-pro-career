// Shared options and formatting for job-post fields (wizard + candidate job view).
// Author: Ryan Naidji

export const LOCATION_TYPE_OPTIONS = [
  { value: 'IN_PERSON', label: 'In person', hint: 'Work from a set location' },
  { value: 'ON_THE_ROAD', label: 'On the road', hint: 'Travel to different sites' },
  { value: 'REMOTE', label: 'Remote', hint: 'No on-site work required' },
  { value: 'HYBRID', label: 'Hybrid', hint: 'Some on-site work required' },
] as const;

export const HIRING_TIMEFRAME_OPTIONS = [
  { value: '1_3_DAYS', label: '1 to 3 days' },
  { value: '3_7_DAYS', label: '3 to 7 days' },
  { value: '1_2_WEEKS', label: '1 to 2 weeks' },
  { value: '2_4_WEEKS', label: '2 to 4 weeks' },
  { value: 'MORE_THAN_4_WEEKS', label: 'More than 4 weeks' },
] as const;

export const JOB_TYPE_OPTIONS = [
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'PART_TIME', label: 'Part-time' },
  { value: 'FULL_TIME', label: 'Full-time' },
  { value: 'TEMPORARY', label: 'Temporary' },
  { value: 'INTERNSHIP', label: 'Internship' },
] as const;

// Experience the job asks for; used by the Browse jobs filter (docs/job-search-filters.md)
export const EXPERIENCE_LEVEL_OPTIONS = [
  { value: 'NO_EXPERIENCE', label: 'No experience needed' },
  { value: 'ENTRY', label: 'Entry level' },
  { value: 'MID', label: 'Mid level' },
  { value: 'SENIOR', label: 'Senior level' },
] as const;

export const PAY_DISPLAY_OPTIONS = [
  { value: 'RANGE', label: 'Range' },
  { value: 'STARTING', label: 'Starting amount' },
  { value: 'MAXIMUM', label: 'Maximum amount' },
  { value: 'EXACT', label: 'Exact amount' },
] as const;

export const PAY_RATE_OPTIONS = [
  { value: 'HOUR', label: 'per hour' },
  { value: 'DAY', label: 'per day' },
  { value: 'WEEK', label: 'per week' },
  { value: 'MONTH', label: 'per month' },
  { value: 'YEAR', label: 'per year' },
] as const;

export const BENEFIT_OPTIONS = [
  'Flexible schedule', 'Dental insurance', '401(k)', 'Parental leave', 'Tuition reimbursement',
  'Retirement plan', 'Employee assistance program', 'Employee discount', 'Referral program',
  '401(k) matching', 'Paid time off', 'Health savings account', 'Life insurance', 'Health insurance',
  'Professional development assistance', 'Vision insurance', 'Flexible spending account',
];

export const labelOf = <T extends { value: string; label: string }>(opts: readonly T[], v?: string) =>
  opts.find((o) => o.value === v)?.label ?? '—';

const money = (v: string) => `$${Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export const formatPay = (display: string, min: string, max: string, rate: string) => {
  const per = labelOf(PAY_RATE_OPTIONS, rate);
  if (display === 'RANGE' && min && max) return `${money(min)} - ${money(max)} ${per}`;
  if (display === 'STARTING' && min) return `From ${money(min)} ${per}`;
  if (display === 'MAXIMUM' && max) return `Up to ${money(max)} ${per}`;
  if (display === 'EXACT' && min) return `${money(min)} ${per}`;
  return '';
};
