import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { logger } from './config/logger.js';
import { startWorker } from './modules/jobs/worker.js';

await connectDatabase();
const server = createApp().listen(env.PORT, () => logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API listening'));
const stopWorker = env.RUN_WORKER ? startWorker() : null;

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  logger.info({ signal }, 'Shutting down');
  setTimeout(() => process.exit(1), 15_000).unref(); // hard stop if something hangs
  await new Promise((resolve) => server.close(resolve));
  await stopWorker?.();
  await disconnectDatabase();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
