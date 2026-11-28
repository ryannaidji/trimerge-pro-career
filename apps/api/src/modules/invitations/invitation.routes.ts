// Employer invitation routes. Admin: create, list, revoke. Public: look up a token, accept it.
// Author: Ryan Naidji
import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/roles';
import { validateRequest } from '../../middleware/validate-request';
import { acceptInvitationSchema, createInvitationSchema } from './invitation.schemas';
import { invitationService } from './invitation.service';

const router = Router();

const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(status).json(await fn(req));
    } catch (error) {
      next(error);
    }
  };

/**
 * @swagger
 * /api/v1/invitations:
 *   post:
 *     summary: Invite a TriMerge recruiter (creates an employer invitation)
 *     description: Employer accounts are created by invitation only. Sends the invitation email (console driver locally) and returns the link so the admin can also share it another way. A new invitation replaces a pending one for the same email. Valid 7 days.
 *     tags: [Invitations]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *               firstName: { type: string }
 *               lastName: { type: string }
 *     responses:
 *       201: { description: Invitation created; returns the invitation and inviteUrl }
 *       409: { description: An account with this email already exists }
 *   get:
 *     summary: List employer invitations (latest 100) with their status
 *     tags: [Invitations]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Invitations with status PENDING, ACCEPTED, EXPIRED or REVOKED }
 */
router.post('/', requireAuth, requireRole('ADMIN'), validateRequest(createInvitationSchema), handle((req) => invitationService.create(req.user!.userId, req.body), 201));
router.get('/', requireAuth, requireRole('ADMIN'), handle(() => invitationService.list()));

/**
 * @swagger
 * /api/v1/invitations/{id}:
 *   delete:
 *     summary: Revoke a pending employer invitation
 *     tags: [Invitations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Invitation revoked }
 *       409: { description: Already accepted }
 */
router.delete('/:id', requireAuth, requireRole('ADMIN'), handle((req) => invitationService.revoke(req.params.id)));

/**
 * @swagger
 * /api/v1/invitations/lookup:
 *   post:
 *     summary: Check an invitation token (public) and return the invited email
 *     tags: [Invitations]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token]
 *             properties:
 *               token: { type: string }
 *     responses:
 *       200: { description: Valid invitation }
 *       404: { description: Unknown or revoked link }
 *       410: { description: Already used or expired }
 */
router.post('/lookup', handle((req) => invitationService.lookup(String(req.body?.token ?? ''))));

/**
 * @swagger
 * /api/v1/invitations/accept:
 *   post:
 *     summary: Accept an invitation (public) and create the recruiter account
 *     description: Creates an active EMPLOYER account (no company details; TriMerge is the only company) and signs the user in.
 *     tags: [Invitations]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, fullName, password, confirmPassword, agreeToTerms]
 *             properties:
 *               token: { type: string }
 *               fullName: { type: string }
 *               password: { type: string, minLength: 12 }
 *               confirmPassword: { type: string }
 *               agreeToTerms: { type: boolean }
 *     responses:
 *       201: { description: Account created; returns tokens and the user }
 *       404: { description: Unknown or revoked link }
 *       409: { description: Account already exists }
 *       410: { description: Already used or expired }
 */
router.post('/accept', validateRequest(acceptInvitationSchema), handle((req) => invitationService.accept(req.body), 201));

export default router;
