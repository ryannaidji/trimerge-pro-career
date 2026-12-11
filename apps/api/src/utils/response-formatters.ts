// Shapes jobs and applications for the API: every record keeps both `_id` and `id`, and id references
// are plain strings. Accepts database rows (which carry `id`) and objects that already have `_id`.

function toId(value: any): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  // Joined record or object with an id (value._id !== value prevents infinite recursion)
  if (typeof value === 'object') {
    if (value._id !== undefined && value._id !== null && value._id !== value) {
      return toId(value._id);
    }
    if (value.id !== undefined && value.id !== null && value.id !== value) {
      return toId(value.id);
    }
    if (typeof value.toString === 'function') {
      const stringValue = value.toString();
      if (stringValue && stringValue !== '[object Object]') {
        return stringValue;
      }
    }
  }

  return String(value);
}

// The record's own id: `_id` when present, otherwise the row's `id`
function ownId(record: Record<string, any>): string | undefined {
  return toId(record._id ?? record.id);
}

export function formatJob(job: any) {
  if (!job) {
    return null;
  }

  const id = ownId(job);

  return {
    ...job,
    _id: id,
    id,
    employerId: toId(job.employerId),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    skills: Array.isArray(job.skills) ? job.skills : [],
  };
}

export function formatApplication(application: any) {
  if (!application) {
    return null;
  }

  const id = ownId(application);

  return {
    ...application,
    _id: id,
    id,
    jobId: toId(application.jobId),
    candidateId: toId(application.candidateId),
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
}
