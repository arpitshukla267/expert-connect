import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
import '../models/index.js';

export async function connectDatabase() {
  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
  });
  // The booking slot guard is a unique index, so every index must exist before we serve traffic.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  logger.info('MongoDB connected and indexes ready');
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

/** readyState 1 = connected. Used by the readiness probe. */
export const dbReady = () => mongoose.connection.readyState === 1;
