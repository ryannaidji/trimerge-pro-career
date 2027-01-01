import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { Request } from 'express';
import { env } from '../config/env';

const skip = () => env.NODE_ENV === 'test';

/**
 * Sensitive auth endpoints (login, register, OTP, password reset) (#20).
 * The web app proxies requests through its server, so many users can share one IP;
 * the key therefore combines the IP with the target email address.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  keyGenerator: (req: Request) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    // Invitation endpoints send a token instead of an email: count per invitation, so recruiters
    // behind the same office IP do not share one budget (the token itself is 256 random bits)
    const token = !email && typeof req.body?.token === 'string'
      ? crypto.createHash('sha256').update(req.body.token).digest('hex').slice(0, 16)
      : '';
    return `${req.ip ?? ''}:${email || token}`;
  },
  message: { message: 'Too many attempts. Please wait 15 minutes and try again.' },
});

/** Coarse limit for the whole API to absorb floods and scraping. */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: { message: 'Too many requests. Please slow down.' },
});
