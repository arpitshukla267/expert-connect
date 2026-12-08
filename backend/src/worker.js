// Standalone worker: run `npm run worker` when the API is started with RUN_WORKER=false.
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { logger } from './config/logger.js';
import { startWorker } from './modules/jobs/worker.js';

await connectDatabase();
const stop = startWorker();
const shutdown = async () => {
  await stop();
  await disconnectDatabase();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
logger.info('Worker process running');
