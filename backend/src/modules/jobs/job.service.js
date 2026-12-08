import { Job } from '../../models/index.js';
import { isDuplicateKey } from '../../utils/errors.js';
import { nowSec } from '../../utils/time.js';
import { REMINDER_OFFSETS } from '../../constants.js';

/**
 * Queue a background job. Jobs are unique per (type, resource), so this is safe to call repeatedly.
 * `reset: true` re-arms a job that already ran (e.g. the calendar sync after a reschedule).
 */
export async function enqueueJob(type, resourceId, runAt = nowSec(), { reset = false, status = 'PENDING' } = {}) {
  const filter = { type, resourceId: String(resourceId) };
  const update = reset
    ? { $set: { status, runAt, attempts: 0, error: null, lockedAt: null } }
    : { $setOnInsert: { status, runAt, attempts: 0 } };
  try {
    await Job.updateOne(filter, update, { upsert: true });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err; // another request created the same job first
    await Job.updateOne(filter, update);
  }
}

/** 24h / 1h / 10min reminders. Reminders whose time has already passed are recorded as SKIPPED. */
export async function scheduleReminders(booking, { reset = false } = {}) {
  const now = nowSec();
  await Promise.all(
    REMINDER_OFFSETS.map((offset) => {
      const runAt = booking.startAt - offset;
      return enqueueJob(`REMINDER_${offset}`, booking._id, runAt, { reset, status: runAt > now ? 'PENDING' : 'SKIPPED' });
    }),
  );
}

export const skipReminders = (bookingId) =>
  Job.updateMany(
    { resourceId: String(bookingId), type: /^REMINDER_/, status: { $in: ['PENDING', 'BLOCKED'] } },
    { $set: { status: 'SKIPPED' } },
  );

/** Admin "retry blocked jobs": re-arm everything that gave up or is waiting on a fix. */
export const retryBlockedJobs = () =>
  Job.updateMany({ status: 'BLOCKED' }, { $set: { status: 'PENDING', attempts: 0, runAt: nowSec(), lockedAt: null } });

export async function listOpenJobs(limit = 100) {
  const rows = await Job.find({ status: { $in: ['PENDING', 'RUNNING', 'BLOCKED'] } })
    .sort({ runAt: 1 })
    .limit(limit)
    .lean();
  return rows.map((j) => ({ id: String(j._id), type: j.type, status: j.status, error: j.error }));
}
