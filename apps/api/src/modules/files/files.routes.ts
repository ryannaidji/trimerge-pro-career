/**
 * Private document downloads (#59).
 * Resumes and cover letters are no longer public: they are served only to
 *  - the candidate who owns them,
 *  - an employer who received an application referencing the candidate's documents,
 *  - administrators.
 * Company logos stay public (they are shown on job postings).
 * Author: Ryan Naidji
 */
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { env } from '../../config/env';
import { requireAuth } from '../../middleware/auth';
import { AppError } from '../../utils/app-error';
import { and, eq, like, or } from 'drizzle-orm';
import { db } from '../../db/client';
import { applications, candidateProfiles, jobs } from '../../db/schema';
import { isUuid } from '../../db/mappers';

const router = Router();
const PRIVATE_FOLDERS = new Set(['resumes', 'cover-letters']);
const SAFE_NAME = /^[a-f0-9]{32}\.[a-z0-9]{1,5}$/;

/** True if the user may read this stored file. */
async function canRead(user: { userId: string; accountType: string }, folder: string, name: string) {
  if (user.accountType === 'ADMIN') return true;
  // Stored URLs end with "/<folder>/<name>"; folder and name were validated (no LIKE wildcards in them)
  const suffix = `%/${folder}/${name}`;

  // Owner: the candidate's profile resume, or a document on one of their applications
  const [profile] = await db
    .select({ userId: candidateProfiles.userId })
    .from(candidateProfiles)
    .where(like(candidateProfiles.resumeUrl, suffix))
    .limit(1);
  const [application] = await db
    .select({ candidateId: applications.candidateId })
    .from(applications)
    .where(or(like(applications.resumeFileUrl, suffix), like(applications.coverLetterFileUrl, suffix)))
    .limit(1);
  const ownerId = profile?.userId ?? application?.candidateId ?? undefined;
  if (!ownerId) return false;
  if (user.accountType === 'TALENT') return ownerId === user.userId;

  if (user.accountType === 'EMPLOYER') {
    if (!isUuid(user.userId)) return false;
    // The employer must have received an application from this candidate
    const [applied] = await db
      .select({ id: applications.id })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(and(eq(applications.candidateId, ownerId), eq(jobs.employerId, user.userId)))
      .limit(1);
    return Boolean(applied);
  }
  return false;
}

router.get('/:folder/:name', requireAuth, async (req, res, next) => {
  try {
    const { folder, name } = req.params;
    if (!PRIVATE_FOLDERS.has(folder) || !SAFE_NAME.test(name)) throw new AppError('Not Found', 404);
    if (!(await canRead(req.user!, folder, name))) throw new AppError('Forbidden', 403);

    const filePath = path.resolve(process.cwd(), env.UPLOADS_DIR, folder, name);
    if (!fs.existsSync(filePath)) throw new AppError('Not Found', 404);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${folder === 'resumes' ? 'resume' : 'cover-letter'}${path.extname(name)}"`);
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

export default router;
