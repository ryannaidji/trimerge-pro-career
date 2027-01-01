// GET /api/v1/public/locations?q=aus -> City / State suggestions for the Browse jobs "Where" box.
// Author: Ryan Naidji
import { Router } from 'express';
import { nearest, suggest } from './geo';

const router = Router();

/**
 * @swagger
 * /api/v1/public/locations:
 *   get:
 *     summary: US city and state suggestions for job search (bundled GeoNames data, no external call)
 *     tags: [Public Jobs]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema:
 *           type: string
 *         description: What the user typed, e.g. "aus" or "austin, t"
 *     responses:
 *       200:
 *         description: "{ suggestions: [{ label, type: city|state, city?, state }] }"
 */
router.get('/', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
  res.set('Cache-Control', 'public, max-age=86400');
  res.json({ suggestions: suggest(q, 8) });
});

/**
 * @swagger
 * /api/v1/public/locations/nearest:
 *   get:
 *     summary: The US city closest to the browser's coordinates ("Your location"); coordinates are not stored or logged
 *     tags: [Public Jobs]
 *     parameters:
 *       - in: query
 *         name: lat
 *         required: true
 *         schema: { type: number }
 *       - in: query
 *         name: lng
 *         required: true
 *         schema: { type: number }
 *     responses:
 *       200: { description: "{ location: { label, city, state } | null }" }
 *       400: { description: Invalid coordinates }
 */
router.get('/nearest', (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ message: 'Invalid coordinates' });
  }
  res.set('Cache-Control', 'no-store');
  res.json({ location: nearest(lat, lng) });
});

export default router;
