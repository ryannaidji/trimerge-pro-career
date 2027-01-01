import { Request, Response, NextFunction } from 'express';
import { jobService } from './job.service';
import { myJobsQuerySchema, tagName } from './job.schemas';

export const createJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.create(req.user!.userId, req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const listJobs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.list(req.query as any);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getJobById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.getById(req.params.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const updateJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.update(req.user!.userId, req.params.id, req.body);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const deleteJob = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.remove(req.user!.userId, req.params.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getMyJobs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = myJobsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Validation error', errors: parsed.error.flatten().fieldErrors });
    }
    const result = await jobService.getMyJobs(req.user!.userId, parsed.data);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const listMyTags = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(200).json(await jobService.listTags(req.user!.userId));
  } catch (error) {
    next(error);
  }
};

export const renameMyTag = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const from = tagName.safeParse(req.params.name);
    if (!from.success) return res.status(400).json({ message: 'Validation error' });
    res.status(200).json(await jobService.renameTag(req.user!.userId, from.data, req.body.name));
  } catch (error) {
    next(error);
  }
};

export const deleteMyTag = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const name = tagName.safeParse(req.params.name);
    if (!name.success) return res.status(400).json({ message: 'Validation error' });
    res.status(200).json(await jobService.deleteTag(req.user!.userId, name.data));
  } catch (error) {
    next(error);
  }
};

export const getEmployerStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await jobService.getEmployerStats(req.user!.userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};