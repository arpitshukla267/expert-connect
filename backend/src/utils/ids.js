import mongoose from 'mongoose';
import { AppError } from './errors.js';

// mongoose.isValidObjectId() accepts any 12-character string, which is far too loose for user input.
export const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
export const isId = (value) => typeof value === 'string' && OBJECT_ID_RE.test(value);

export function parseId(value, message = 'Not found.') {
  if (!isId(value)) throw new AppError(404, message);
  return value;
}

export const oid = (value) => new mongoose.Types.ObjectId(String(value));
export const str = (value) => (value == null ? value : String(value));
