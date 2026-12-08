import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { safeEqual } from '../lib/security.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const isCronRequest = (req) => {
  const header = req.get('authorization') || '';
  return Boolean(env.CRON_SECRET) && safeEqual(header, `Bearer ${env.CRON_SECRET}`);
};

/**
 * Cookie sessions need CSRF protection. Every state-changing request must come from an allow-listed browser
 * origin and be JSON (which a cross-site HTML form cannot send). Cron calls authenticate with a bearer secret.
 */
export function csrfGuard(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.path === '/jobs/run' && isCronRequest(req)) return next();
  const origin = req.get('origin');
  if (!origin || !env.allowedOrigins.includes(origin)) throw new AppError(403, 'Invalid request origin.');
  if (!(req.get('content-type') || '').includes('application/json')) throw new AppError(415, 'JSON requests are required.');
  next();
}
