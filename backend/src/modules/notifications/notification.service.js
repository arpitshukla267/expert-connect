import { Notification } from '../../models/index.js';
import { logger } from '../../config/logger.js';
import { toSec } from '../../utils/time.js';

/**
 * Create in-app notifications. Never throws: a failed notification must not undo a payment or a booking.
 * Pass `dedupeKey` to make the call idempotent (retries, webhook redeliveries).
 */
export async function notify(userIds, { type, title, body, bookingId, dedupeKey }) {
  const unique = [...new Set(userIds.filter(Boolean).map(String))];
  await Promise.all(
    unique.map(async (userId) => {
      try {
        if (dedupeKey) {
          await Notification.updateOne(
            { userId, dedupeKey },
            { $setOnInsert: { type, title, body, ...(bookingId ? { bookingId } : {}) } },
            { upsert: true },
          );
        } else {
          await Notification.create({ userId, type, title, body, ...(bookingId ? { bookingId } : {}) });
        }
      } catch (err) {
        if (err?.code !== 11000) logger.warn({ err, userId, type }, 'Could not create notification');
      }
    }),
  );
}

export async function listNotifications(userId, limit = 50) {
  const rows = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.map((n) => ({
    id: String(n._id),
    title: n.title,
    body: n.body,
    read: n.read ? 1 : 0,
    created_at: toSec(n.createdAt),
    type: n.type,
    booking_id: n.bookingId ? String(n.bookingId) : null,
  }));
}

export async function markAllRead(userId) {
  await Notification.updateMany({ userId, read: false }, { $set: { read: true } });
}
