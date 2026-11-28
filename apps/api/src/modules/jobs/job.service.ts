import { escapeRegex } from '../../utils/escape-regex';
import { AppError } from '../../utils/app-error';
import { formatJob } from '../../utils/response-formatters';
import { UserModel } from '../users/user.model';
import { Types } from 'mongoose';
import { ApplicationModel } from '../applications/application.model';
import { JobModel } from './job.model';
import { CreateJobInput, UpdateJobInput, ListJobsQuery, MyJobsQuery } from './job.schemas';

// Tags are compared without case; the first spelling is kept
export function normalizeTags(tags: string[] | undefined): string[] | undefined {
  if (!tags) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

const tagRegex = (tag: string) => new RegExp(`^${escapeRegex(tag)}$`, 'i');

export const jobService = {
  async create(employerId: string, input: CreateJobInput) {
    const user = await UserModel.findById(employerId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.accountType !== 'EMPLOYER') {
      throw new AppError('Forbidden', 403);
    }

    const job = await JobModel.create({
      employerId,
      ...input,
      ...(input.tags && { tags: normalizeTags(input.tags) }),
      status: input.status ?? 'OPEN',
    });

    return { job: formatJob(job) };
  },

  async list(query: ListJobsQuery) {
    const { page, limit, status, employmentType, department, location, search } = query;

    const filter: any = {};

    if (status) filter.status = status;
    if (employmentType) filter.employmentType = employmentType;
    if (department) filter.department = department;
    if (location) filter.location = { $regex: escapeRegex(location), $options: 'i' };
    if (search) {
      filter.$or = [
        { title: { $regex: escapeRegex(search), $options: 'i' } },
        { description: { $regex: escapeRegex(search), $options: 'i' } },
        { skills: { $regex: escapeRegex(search), $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [jobs, total] = await Promise.all([
      JobModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      JobModel.countDocuments(filter),
    ]);

    return {
      jobs: jobs.map((job) => formatJob(job)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(id: string) {
    const job = await JobModel.findById(id);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    return { job: formatJob(job) };
  },

  async update(employerId: string, jobId: string, input: UpdateJobInput) {
    const job = await JobModel.findById(jobId).select('+tags');

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId.toString() !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    Object.assign(job, input, input.tags ? { tags: normalizeTags(input.tags) } : {});
    await job.save();

    return { job: formatJob(job) };
  },

  async remove(employerId: string, jobId: string) {
    const job = await JobModel.findById(jobId);

    if (!job) {
      throw new AppError('Job not found', 404);
    }

    if (job.employerId.toString() !== employerId) {
      throw new AppError('Forbidden', 403);
    }

    await JobModel.findByIdAndDelete(jobId);

    return { message: 'Job deleted successfully.' };
  },

  // Employer portal jobs table: filters, sort and candidate counts (All / New) per job
  async getMyJobs(employerId: string, query: MyJobsQuery) {
    const { page, limit, status, search, location, tag, sort } = query;
    const filter: Record<string, unknown> = { employerId };
    if (status?.length) filter.status = { $in: status };
    if (search) filter.title = { $regex: escapeRegex(search), $options: 'i' };
    if (location) filter.location = { $regex: escapeRegex(location), $options: 'i' };
    if (tag) filter.tags = tagRegex(tag);

    const order: Record<string, 1 | -1> =
      sort === 'oldest' ? { createdAt: 1 } : sort === 'title' ? { title: 1, createdAt: -1 } : { createdAt: -1 };
    const skip = (page - 1) * limit;

    const [jobs, total] = await Promise.all([
      JobModel.find(filter).select('+tags').sort(order).collation({ locale: 'en', strength: 2 }).skip(skip).limit(limit),
      JobModel.countDocuments(filter),
    ]);

    // One aggregation for the whole page instead of one request per job
    const counts = jobs.length
      ? await ApplicationModel.aggregate<{ _id: Types.ObjectId; total: number; new: number }>([
          { $match: { jobId: { $in: jobs.map((j) => j._id) } } },
          { $group: { _id: '$jobId', total: { $sum: 1 }, new: { $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, 1, 0] } } } },
        ])
      : [];
    const byJob = new Map(counts.map((c) => [String(c._id), c]));

    return {
      jobs: jobs.map((job) => {
        const c = byJob.get(String(job._id));
        return { ...formatJob(job), candidates: { total: c?.total ?? 0, new: c?.new ?? 0 } };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Tags used on the employer's jobs, with how many jobs carry each one
  async listTags(employerId: string) {
    const rows = await JobModel.aggregate<{ _id: string; name: string; jobs: number; lastUsed: Date }>([
      { $match: { employerId: new Types.ObjectId(employerId) } },
      { $unwind: '$tags' },
      { $group: { _id: { $toLower: '$tags' }, name: { $first: '$tags' }, jobs: { $sum: 1 }, lastUsed: { $max: '$updatedAt' } } },
      { $sort: { _id: 1 } },
    ]);
    return { tags: rows.map((r) => ({ name: r.name, jobs: r.jobs, lastUsed: r.lastUsed })) };
  },

  // Rename a tag on every job of this employer (merges into an existing tag of the new name)
  async renameTag(employerId: string, from: string, to: string) {
    const jobs = await JobModel.find({ employerId, tags: tagRegex(from) }).select('+tags');
    if (!jobs.length) throw new AppError('Tag not found', 404);
    for (const job of jobs) {
      const next = (job.tags ?? []).map((t) => (t.toLowerCase() === from.toLowerCase() ? to : t));
      job.tags = normalizeTags(next) ?? [];
      await job.save();
    }
    return { tag: { name: to.trim(), jobs: jobs.length } };
  },

  // Remove a tag from every job of this employer; the jobs themselves are kept
  async deleteTag(employerId: string, name: string) {
    const jobs = await JobModel.find({ employerId, tags: tagRegex(name) }).select('+tags');
    if (!jobs.length) throw new AppError('Tag not found', 404);
    for (const job of jobs) {
      job.tags = (job.tags ?? []).filter((t) => t.toLowerCase() !== name.toLowerCase());
      await job.save();
    }
    return { message: 'Tag removed', jobs: jobs.length };
  },

  async getEmployerStats(employerId: string) {
    const [totalJobs, openJobs, closedJobs, draftJobs] = await Promise.all([
      JobModel.countDocuments({ employerId }),
      JobModel.countDocuments({ employerId, status: 'OPEN' }),
      JobModel.countDocuments({ employerId, status: 'CLOSED' }),
      JobModel.countDocuments({ employerId, status: 'DRAFT' }),
    ]);

    return {
      stats: {
        totalJobs,
        openJobs,
        closedJobs,
        draftJobs,
      },
    };
  },
};