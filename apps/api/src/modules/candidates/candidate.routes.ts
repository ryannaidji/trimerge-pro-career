import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../utils/app-error';
import { profilePhotoService } from './candidate.service';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validateRequest } from '../../middleware/validate-request';
import { candidateSearchQuerySchema, searchCandidates } from './candidate-search.service';
import {
  createCandidateProfileSchema,
  updateCandidateProfileSchema,
} from './candidate.schemas';
import {
  createCandidateProfile,
  getMyCandidateProfile,
  updateMyCandidateProfile,
  getCandidateProfileById,
} from './candidate.controller';

const router = Router();

/**
 * @swagger
 * /api/v1/candidates/search:
 *   get:
 *     summary: Search active candidates by keywords, skills and location (employers and admins)
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 */
router.get('/search', requireAuth, requireRole('EMPLOYER', 'ADMIN'), async (req, res, next) => {
  try {
    const parsed = candidateSearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Validation error', errors: parsed.error.flatten().fieldErrors });
    }
    res.json(await searchCandidates(parsed.data));
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/v1/candidates:
 *   post:
 *     summary: Create candidate profile
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               headline:
 *                 type: string
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *               experienceLevel:
 *                 type: string
 *               location:
 *                 type: string
 *               bio:
 *                 type: string
 *               resumeUrl:
 *                 type: string
 *               portfolioUrl:
 *                 type: string
 *               linkedinUrl:
 *                 type: string
 *               githubUrl:
 *                 type: string
 *     responses:
 *       201:
 *         description: Candidate profile created successfully
 *       403:
 *         description: Forbidden
 */
router.post(
  '/',
  requireAuth,
  requireRole('TALENT'),
  validateRequest(createCandidateProfileSchema),
  createCandidateProfile
);

/**
 * @swagger
 * /api/v1/candidates/me:
 *   get:
 *     summary: Get current candidate profile
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Candidate profile returned successfully
 *       404:
 *         description: Candidate profile not found
 */
router.get(
  '/me',
  requireAuth,
  requireRole('TALENT'),
  getMyCandidateProfile
);

/**
 * @swagger
 * /api/v1/candidates/me:
 *   put:
 *     summary: Update current candidate profile
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               headline:
 *                 type: string
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *               experienceLevel:
 *                 type: string
 *               location:
 *                 type: string
 *               bio:
 *                 type: string
 *               resumeUrl:
 *                 type: string
 *               portfolioUrl:
 *                 type: string
 *               linkedinUrl:
 *                 type: string
 *               githubUrl:
 *                 type: string
 *     responses:
 *       200:
 *         description: Candidate profile updated successfully
 *       404:
 *         description: Candidate profile not found
 */
router.put(
  '/me',
  requireAuth,
  requireRole('TALENT'),
  validateRequest(updateCandidateProfileSchema),
  updateMyCandidateProfile
);

// Profile photo: JPG, PNG or WebP up to 2 MB (the real type is checked from the bytes in storeFile)
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) return cb(new AppError('Use a JPG, PNG or WebP image', 400));
    cb(null, true);
  },
});

/**
 * @swagger
 * /api/v1/candidates/me/photo:
 *   post:
 *     summary: Upload or replace the candidate's profile photo (multipart field "photo")
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 *   delete:
 *     summary: Remove the profile photo (initials are shown instead)
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 */
router.post(
  '/me/photo',
  requireAuth,
  requireRole('TALENT'),
  (req, res, next) => {
    photoUpload.single('photo')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        return next(new AppError(err.code === 'LIMIT_FILE_SIZE' ? 'The photo must be 2 MB or smaller' : `Upload error: ${err.message}`, 400));
      }
      next(err);
    });
  },
  async (req, res, next) => {
    try {
      res.status(200).json(await profilePhotoService.upload(req.user!.userId, req.file));
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/me/photo', requireAuth, requireRole('TALENT'), async (req, res, next) => {
  try {
    res.status(200).json(await profilePhotoService.remove(req.user!.userId));
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/v1/candidates/{id}:
 *   get:
 *     summary: Get candidate profile by ID
 *     tags: [Candidates]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate profile ID
 *     responses:
 *       200:
 *         description: Candidate profile returned successfully
 *       404:
 *         description: Candidate profile not found
 */
router.get(
  '/:id',
  requireAuth,
  // Candidate profiles contain personal data: employers and admins only (#19)
  requireRole('EMPLOYER', 'ADMIN'),
  getCandidateProfileById
);

export default router;