import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { autoCompleteSessions, releaseExpiredHolds } from '../bookings/booking.service.js';
import { processDueJobs } from './job.runner.js';

/** One maintenance pass: due jobs, expired slot holds, and sessions nobody completed. Each step is isolated. */
export async function runMaintenance() {
  const steps = {
    jobs: () => processDueJobs(20),
    holds: () => releaseExpiredHolds(),
    autoComplete: () => autoCompleteSessions(),
  };
  const result = {};
  for (const [name, step] of Object.entries(steps)) {
    try {
      result[name] = await step();
    } catch (err) {
      logger.error({ err, step: name }, 'Maintenance step failed');
    }
  }
  return result;
}

/** Start the polling loop. Returns a function that stops it and waits for the current pass to finish. */
export function startWorker() {
  let stopped = false;
  let timer;
  let running = Promise.resolve();
  const tick = () => {
    running = runMaintenance().finally(() => {
      if (!stopped) timer = setTimeout(tick, env.WORKER_INTERVAL_SECONDS * 1000);
    });
  };
  timer = setTimeout(tick, 2000);
  logger.info({ everySeconds: env.WORKER_INTERVAL_SECONDS }, 'Job worker started');
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
