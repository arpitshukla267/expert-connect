import pino from 'pino';
import { env } from './env.js';

function devTransport() {
  if (env.isProd) return undefined;
  try {
    // pino-pretty is an optional dev dependency.
    import.meta.resolve('pino-pretty');
    return { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } };
  } catch {
    return undefined;
  }
}

export const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'req.headers["x-razorpay-signature"]',
      'res.headers["set-cookie"]',
    ],
    censor: '[redacted]',
  },
  transport: devTransport(),
});
