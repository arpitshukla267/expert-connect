import { Session } from '../../models/index.js';
import { env } from '../../config/env.js';
import { SESSION_COOKIE } from '../../constants.js';
import { randomToken, sha256Hex } from '../../lib/security.js';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: env.COOKIE_SAME_SITE,
  secure: env.cookieSecure,
  path: '/',
  maxAge: env.SESSION_TTL_DAYS * 86_400_000,
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

/** Start a session. Only a SHA-256 of the token is stored, so a database leak cannot be replayed as cookies. */
export async function createSession(req, res, userId) {
  const token = randomToken(32);
  await Session.create({
    tokenHash: sha256Hex(token),
    userId,
    expiresAt: new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000),
    userAgent: req.get('user-agent')?.slice(0, 300),
    ip: req.ip,
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

export async function destroyCurrentSession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === 'string') await Session.deleteOne({ tokenHash: sha256Hex(token) });
  const { maxAge: _ignored, ...clear } = cookieOptions();
  res.clearCookie(SESSION_COOKIE, clear);
}

/** Sign a user out everywhere. `exceptToken` keeps the caller's own session (used after a password change). */
export async function destroyUserSessions(userId, exceptToken) {
  const filter = { userId };
  if (exceptToken) filter.tokenHash = { $ne: sha256Hex(exceptToken) };
  await Session.deleteMany(filter);
}
