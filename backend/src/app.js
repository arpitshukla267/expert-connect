import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimitMw from 'express-rate-limit';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { loadSession } from './middleware/auth.js';
import { csrfGuard } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/error.js';
import health from './modules/health/health.routes.js';
import { webhookHandler } from './modules/payments/payment.routes.js';
import apiRouter from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.get('x-request-id') || randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
    }),
  );
  app.use(helmet());
  app.use(compression());
  app.use(
    cors({
      credentials: true,
      origin: (origin, cb) => cb(null, !origin || env.allowedOrigins.includes(origin)),
    }),
  );

  app.use(health); // probes at the root: /health, /ready

  // Razorpay signs the exact bytes it sends, so the webhook must see the raw body — before express.json().
  app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhookHandler);

  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  app.use('/api', (_req, res, next) => (res.setHeader('Cache-Control', 'no-store'), next()));
  app.use('/api', rateLimitMw({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please slow down.' } }));
  app.use('/api', loadSession, csrfGuard, apiRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
