import { Job } from '../../models/index.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/errors.js';
import { nowSec } from '../../utils/time.js';
import { JOB_MAX_ATTEMPTS } from '../../constants.js';
import { handlerFor } from './job.handlers.js';

const LOCK_TIMEOUT = 300; // a RUNNING job untouched for 5 minutes is assumed to belong to a crashed worker

/** Atomically take the next due job. Safe with many workers: only one gets each job. */
function claimNext() {
  const now = nowSec();
  return Job.findOneAndUpdate(
    {
      attempts: { $lt: JOB_MAX_ATTEMPTS },
      $or: [
        { status: { $in: ['PENDING', 'BLOCKED'] }, runAt: { $lte: now } },
        { status: 'RUNNING', lockedAt: { $lte: now - LOCK_TIMEOUT } },
      ],
    },
    { $set: { status: 'RUNNING', lockedAt: now }, $inc: { attempts: 1 } },
    { sort: { runAt: 1 }, new: true },
  );
}

async function runJob(job) {
  try {
    const handler = handlerFor(job.type);
    const outcome = handler ? await handler(job) : 'skip';
    await Job.updateOne({ _id: job._id }, { $set: { status: outcome === 'skip' ? 'SKIPPED' : 'DONE', error: null, lockedAt: null } });
  } catch (err) {
    const message = err instanceof AppError ? err.message : 'Provider request failed. Retry from the admin dashboard.';
    if (!(err instanceof AppError)) logger.error({ err, job: job.type, resource: job.resourceId }, 'Job failed');
    // Exponential backoff: 1, 2, 4 … minutes up to an hour. After JOB_MAX_ATTEMPTS it waits for an admin retry.
    const delay = Math.min(60 * 2 ** (job.attempts - 1), 3600);
    await Job.updateOne({ _id: job._id }, { $set: { status: 'BLOCKED', error: message, runAt: nowSec() + delay, lockedAt: null } });
  }
}

export async function processDueJobs(limit = 20) {
  let processed = 0;
  while (processed < limit) {
    const job = await claimNext();
    if (!job) break;
    await runJob(job);
    processed++;
  }
  return { processed };
}

/** Run due jobs in the background right now (used right after a payment so the Meet link appears quickly). */
export function kickWorker() {
  setImmediate(() => processDueJobs(5).catch((err) => logger.error({ err }, 'kickWorker failed')));
}
