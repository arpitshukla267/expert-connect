import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../utils/errors.js';
import { logger } from '../config/logger.js';

export const notFound = (_req, _res, next) => next(new AppError(404, 'Page not found.'));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const fail = (status, message) => res.status(status).json({ error: message });

  if (err instanceof ZodError) return fail(400, err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  if (err instanceof AppError) return fail(err.status, err.message);
  if (err?.type === 'entity.too.large') return fail(413, 'Request too large.');
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) return fail(400, 'Invalid request.');
  if (err?.code === 11000) return fail(409, 'This record already exists.');
  if (err instanceof mongoose.Error.CastError || err instanceof mongoose.Error.ValidationError) return fail(400, 'Invalid request.');

  (req.log ?? logger).error({ err }, 'Unhandled request error');
  return fail(500, 'Unable to complete the request. Please try again.');
}
