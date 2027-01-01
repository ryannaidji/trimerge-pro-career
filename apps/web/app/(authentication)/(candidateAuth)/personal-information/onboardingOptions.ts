// Labels for the candidate onboarding and "My profile" fields.
// The values match apps/api/src/modules/candidates/candidate.constants.ts.
// Author: Ryan Naidji

export const ONBOARDING_STEPS = [
  { key: 'RESUME', title: 'Resume' },
  { key: 'CONTACT', title: 'Contact & location' },
  { key: 'PREFERENCES', title: 'Job preferences' },
  { key: 'EXPERIENCE', title: 'Experience & skills' },
  { key: 'REVIEW', title: 'Review' },
] as const;

export const JOB_TYPE_OPTIONS = [
  { value: 'FULL_TIME', label: 'Full-time' },
  { value: 'PART_TIME', label: 'Part-time' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'TEMPORARY', label: 'Temporary' },
  { value: 'INTERNSHIP', label: 'Internship' },
] as const;

export const WORK_SETTING_OPTIONS = [
  { value: 'IN_PERSON', label: 'On-site' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'REMOTE', label: 'Remote' },
] as const;

export const PAY_PERIOD_OPTIONS = [
  { value: 'HOUR', label: 'per hour' },
  { value: 'DAY', label: 'per day' },
  { value: 'WEEK', label: 'per week' },
  { value: 'MONTH', label: 'per month' },
  { value: 'YEAR', label: 'per year' },
] as const;

export const AVAILABILITY_OPTIONS = [
  { value: 'IMMEDIATELY', label: 'Immediately' },
  { value: 'WITHIN_2_WEEKS', label: 'Within 2 weeks' },
  { value: 'WITHIN_1_MONTH', label: 'Within a month' },
  { value: 'MORE_THAN_1_MONTH', label: 'In more than a month' },
] as const;

// Profile > Preferences only (values: WORK_SCHEDULES in the API)
export const WORK_SCHEDULE_OPTIONS = [
  { value: 'MONDAY_TO_FRIDAY', label: 'Monday to Friday' },
  { value: 'WEEKENDS', label: 'Weekends' },
  { value: 'DAY_SHIFT', label: 'Day shift' },
  { value: 'NIGHT_SHIFT', label: 'Night shift' },
  { value: 'OVERTIME', label: 'Overtime' },
  { value: 'ON_CALL', label: 'On call' },
  { value: 'FLEXIBLE', label: 'Flexible hours' },
] as const;

export const CLEARANCE_OPTIONS = [
  { value: 'NONE', label: 'None' },
  { value: 'PUBLIC_TRUST', label: 'Public Trust' },
  { value: 'SECRET', label: 'Secret' },
  { value: 'TOP_SECRET', label: 'Top Secret' },
  { value: 'TS_SCI', label: 'TS/SCI' },
] as const;

export const EDUCATION_OPTIONS = [
  { value: 'HIGH_SCHOOL', label: 'High school diploma or GED' },
  { value: 'ASSOCIATE', label: "Associate's degree" },
  { value: 'BACHELOR', label: "Bachelor's degree" },
  { value: 'MASTER', label: "Master's degree" },
  { value: 'DOCTORATE', label: 'Doctorate' },
  { value: 'OTHER', label: 'Other' },
] as const;

export function labelOf(options: readonly { value: string; label: string }[], value?: string | null) {
  return options.find((o) => o.value === value)?.label ?? '';
}
