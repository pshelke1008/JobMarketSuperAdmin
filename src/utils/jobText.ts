import { formatSalaryRange } from './helpers';

/** '1 - 3 years', 'Fresher', or a dash when the job does not say. */
export const showExperience = (job: any): string => {
  const min = job.min_experience == null ? null : Number(job.min_experience);
  const max = job.max_experience == null ? null : Number(job.max_experience);
  if (job.experience_required === false || (min === 0 && !max)) return 'Fresher';
  if (min === null && max === null) return '—';
  if (max === null || max < (min || 0)) return `${min}+ years`;
  return min === max ? `${max} years` : `${min || 0} - ${max} years`;
};

/** The saved salary with its period, or 'Not Disclosed'. */
export const showSalary = (job: any): string => formatSalaryRange(job.salary_min, job.salary_max);

/** Requirements are a list, but some older jobs hold plain text. */
export const toList = (value: unknown): string[] => {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split('\n') : [];
  return items.map((item) => String(item).trim()).filter(Boolean);
};
