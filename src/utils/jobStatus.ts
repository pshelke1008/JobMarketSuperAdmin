export type JobStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'CLOSED' | 'UNPUBLISHED' | 'DELETED';

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  PENDING_REVIEW: 'Pending Review',
  APPROVED: 'Live',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
  UNPUBLISHED: 'Unpublished',
  DELETED: 'Deleted'
};

/**
 * Older jobs have other names for the same status, or none, which the server treats as live. The server also says
 * whether people can see the job now: one that is full or past its last date is closed, even before it is marked so.
 */
export const getJobStatus = (job: { status?: unknown; is_live?: boolean | null }): JobStatus => {
  const value = String(job.status || '').trim().toUpperCase();
  if (['', 'ACTIVE', 'APPROVED'].includes(value)) return job.is_live === false ? 'CLOSED' : 'APPROVED';
  return value in JOB_STATUS_LABELS ? (value as JobStatus) : 'PENDING_REVIEW';
};

export const JOB_STATUS_CLASSES: Record<JobStatus, string> = {
  PENDING_REVIEW: 'status-pending',
  APPROVED: 'status-active',
  REJECTED: 'status-blocked',
  CLOSED: 'status-inactive',
  UNPUBLISHED: 'status-inactive',
  DELETED: 'status-inactive'
};
