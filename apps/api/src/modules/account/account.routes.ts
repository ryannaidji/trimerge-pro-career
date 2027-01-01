/**
 * Account self-service and candidate recommendations.
 *  POST   /api/v1/auth/logout                 revoke the refresh token (#56)
 *  DELETE /api/v1/account                     delete my account and data, password required (#58)
 *  GET    /api/v1/recommendations/jobs        open jobs ranked for the signed-in candidate (#52)
 * Author: Ryan Naidji
 */
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validateRequest } from '../../middleware/validate-request';
import { AppError } from '../../utils/app-error';
import { formatJob } from '../../utils/response-formatters';
import { deleteStoredFile } from '../../lib/storage';
import { adminService } from '../admin/admin.service';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/client';
import { applications, candidateProfiles, employerProfiles, jobs, refreshTokens, users } from '../../db/schema';
import { isUuid, publicJob, withId } from '../../db/mappers';
import { findUserById } from '../users/user.queries';
import { calculateSkillScore, getTextMatchScore, getTitleMatchScore } from '../dashboard/dashboard.service';

const router = Router();

/** Remove every uploaded file that belongs to a user (resumes, cover letters, logo). */
export async function deleteUserFiles(userId: string) {
  if (!isUuid(userId)) return;
  const [[profile], [employer], [account], appFiles] = await Promise.all([
    db.select({ resumeUrl: candidateProfiles.resumeUrl }).from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1),
    db.select({ logoUrl: employerProfiles.logoUrl }).from(employerProfiles).where(eq(employerProfiles.userId, userId)).limit(1),
    db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, userId)).limit(1),
    db
      .select({ resumeFileUrl: applications.resumeFileUrl, coverLetterFileUrl: applications.coverLetterFileUrl })
      .from(applications)
      .where(eq(applications.candidateId, userId)),
  ]);
  const urls = [
    profile?.resumeUrl,
    employer?.logoUrl,
    account?.avatarUrl,
    ...appFiles.flatMap((a) => [a.resumeFileUrl, a.coverLetterFileUrl]),
  ];
  await Promise.all(urls.map((u) => deleteStoredFile(u ?? undefined)));
}

// ---- Logout (#56): the refresh token can no longer be used, even if it was copied
const logoutSchema = z.object({ refreshToken: z.string().min(1).optional() });
router.post('/api/v1/auth/logout', validateRequest(logoutSchema), async (req, res, next) => {
  try {
    const token: string | undefined = req.body.refreshToken;
    if (token) {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
    }
    res.json({ message: 'Signed out.' });
  } catch (error) {
    next(error);
  }
});

// ---- Self-service account deletion (#58)
const deleteSchema = z.object({ password: z.string().min(1) });
router.delete('/api/v1/account', requireAuth, validateRequest(deleteSchema), async (req, res, next) => {
  try {
    const user = await findUserById(req.user!.userId);
    if (!user) throw new AppError('User not found', 404);
    if (user.accountType === 'ADMIN') throw new AppError('Admin accounts cannot be deleted here', 403);
    const valid = await bcrypt.compare(req.body.password, user.passwordHash);
    if (!valid) throw new AppError('Incorrect password', 401);

    await deleteUserFiles(user.id);
    await adminService.deleteUser(user.id);
    res.json({ message: 'Your account and its data have been deleted.' });
  } catch (error) {
    next(error);
  }
});

// ---- Recommended jobs for the signed-in candidate (#52), rule-based (no AI)
router.get('/api/v1/recommendations/jobs', requireAuth, requireRole('TALENT'), async (req, res, next) => {
  try {
    const userId = req.user!.userId;
    const [profile] = isUuid(userId)
      ? await db
          .select({
            skills: candidateProfiles.skills,
            jobTitleOrDesiredRole: candidateProfiles.jobTitleOrDesiredRole,
            headline: candidateProfiles.headline,
            professionalSummary: candidateProfiles.professionalSummary,
          })
          .from(candidateProfiles)
          .where(eq(candidateProfiles.userId, userId))
          .limit(1)
      : [];
    const applied = new Set(
      isUuid(userId)
        ? (await db.select({ jobId: applications.jobId }).from(applications).where(eq(applications.candidateId, userId))).map(
            (a) => a.jobId
          )
        : []
    );
    const openJobs = await db.select().from(jobs).where(eq(jobs.status, 'OPEN')).orderBy(desc(jobs.createdAt)).limit(300);
    const candidateTitle = profile?.jobTitleOrDesiredRole || profile?.headline || '';
    const candidateText = [candidateTitle, profile?.professionalSummary, ...(profile?.skills || [])].filter(Boolean).join(' ');

    const ranked = openJobs
      .filter((job) => !applied.has(job.id))
      .map((job) => {
        const { skillScore, matchedSkills } = calculateSkillScore(job.skills || [], profile?.skills || []);
        const score =
          skillScore +
          getTitleMatchScore(job.title, candidateTitle) +
          getTextMatchScore([job.title, job.description, job.requirements].filter(Boolean).join(' '), candidateText);
        return { job: formatJob(withId(publicJob(job))), score: Math.min(100, score), matchedSkills };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    res.json({ recommendations: ranked, profileComplete: Boolean(profile?.skills?.length || candidateTitle) });
  } catch (error) {
    next(error);
  }
});

export default router;
