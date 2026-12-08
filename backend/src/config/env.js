import 'dotenv/config';
import { z } from 'zod';

const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');
const text = z.string().default('');
const csv = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  );
const int = (def, min, max) => z.coerce.number().int().min(min).max(max).default(def);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(5000, 1, 65535),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  ALLOWED_ORIGINS: csv,
  TRUST_PROXY: z.string().default('0'),
  COOKIE_DOMAIN: text,
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SESSION_TTL_DAYS: int(7, 1, 90),

  RAZORPAY_KEY_ID: text,
  RAZORPAY_KEY_SECRET: text,
  RAZORPAY_WEBHOOK_SECRET: text,

  GOOGLE_CLIENT_ID: text,
  GOOGLE_CLIENT_SECRET: text,
  GOOGLE_REFRESH_TOKEN: text,
  GOOGLE_CALENDAR_ID: z.string().default('primary'),

  RESEND_API_KEY: text,
  EMAIL_FROM: text,

  RUN_WORKER: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  WORKER_INTERVAL_SECONDS: int(30, 5, 3600),
  CRON_SECRET: text,

  PENDING_HOLD_MINUTES: int(10, 1, 120),
  BOOKING_LEAD_MINUTES: int(30, 0, 1440),
  MAX_PENDING_HOLDS_PER_CUSTOMER: int(3, 1, 20),
  AUTO_COMPLETE_AFTER_HOURS: int(24, 0, 720),

  LOCAL_TEST_MODE: flag,

  ADMIN_EMAIL: text,
  ADMIN_PASSWORD: text,
  DEMO_PASSWORD: text,
});

// Blank values in a copied .env.example should behave like "unset".
const source = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
const parsed = schema.safeParse(source);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
}
const v = parsed.data;
const isProd = v.NODE_ENV === 'production';

if (isProd && v.LOCAL_TEST_MODE) {
  throw new Error('LOCAL_TEST_MODE must not be enabled when NODE_ENV=production.');
}

function trustProxy(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const appOrigin = new URL(v.APP_URL).origin;
const allowedOrigins = v.ALLOWED_ORIGINS.length
  ? v.ALLOWED_ORIGINS.map((o) => new URL(o).origin)
  : isProd
    ? [appOrigin]
    : [appOrigin, 'http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173'];

export const env = Object.freeze({
  ...v,
  isProd,
  isTest: v.NODE_ENV === 'test',
  trustProxy: trustProxy(v.TRUST_PROXY),
  allowedOrigins: [...new Set(allowedOrigins)],
  cookieSecure: isProd || v.COOKIE_SAME_SITE === 'none',
});

/** Local checkout that skips Razorpay. Never available in production. */
export function testModeEnabled() {
  return env.LOCAL_TEST_MODE && !env.isProd;
}

/** Which third-party integrations have credentials. Surfaced to the UI as `integrations`. */
export const integrationFlags = () => ({
  testMode: testModeEnabled(),
  payments: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
  calendar: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN),
  email: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
});
