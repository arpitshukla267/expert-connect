import { RateLimit } from '../models/index.js';
import { AppError, isDuplicateKey } from '../utils/errors.js';
import { sha256Hex } from '../lib/security.js';
import { nowSec } from '../utils/time.js';

/**
 * Fixed-window counter stored in MongoDB so the limit holds across every API instance.
 * Keys are hashed, so emails and IPs are never stored in plain text.
 */
export async function rateLimit(key, limit = 10, windowSec = 900) {
  const bucket = Math.floor(nowSec() / windowSec);
  const hashed = sha256Hex(`${key}:${bucket}`);
  const expiresAt = new Date(((bucket + 1) * windowSec + 60) * 1000);
  const hit = () =>
    RateLimit.findOneAndUpdate({ key: hashed }, { $inc: { hits: 1 }, $setOnInsert: { expiresAt } }, { upsert: true, new: true });
  let row;
  try {
    row = await hit();
  } catch (err) {
    if (!isDuplicateKey(err)) throw err; // two first requests raced to create the row; the second simply increments
    row = await hit();
  }
  if (row.hits > limit) throw new AppError(429, 'Too many attempts. Please try again in 15 minutes.');
}
