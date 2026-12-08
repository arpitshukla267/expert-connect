import { Session, User } from '../models/index.js';
import { SESSION_COOKIE } from '../constants.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/http.js';
import { sha256Hex } from '../lib/security.js';
import { serializeUser } from '../modules/users/user.serializer.js';

/** Resolve the session cookie to `req.user` (the API `User` shape) or null. Never rejects the request. */
export const loadSession = asyncHandler(async (req, _res, next) => {
  req.user = null;
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)) {
    const session = await Session.findOne({ tokenHash: sha256Hex(token), expiresAt: { $gt: new Date() } }).lean();
    if (session) {
      const user = await User.findById(session.userId).lean();
      if (user && !user.disabled) req.user = serializeUser(user);
    }
  }
  next();
});

/** Require a signed-in user, optionally restricted to certain roles. */
export const requireAuth =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw new AppError(401, 'Please sign in to continue.');
    if (roles.length && !roles.includes(req.user.role)) throw new AppError(403, 'You do not have access to this action.');
    next();
  };
