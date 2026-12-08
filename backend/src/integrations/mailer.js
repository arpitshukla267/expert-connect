import { env, integrationFlags } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export const emailConfigured = () => integrationFlags().email;

/** Send one email through Resend. `idempotencyKey` stops a retried job from emailing twice. */
export async function sendEmail({ to, subject, text, idempotencyKey }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    logger.error({ status: response.status, body: await response.text().catch(() => '') }, 'Email delivery failed');
    throw new AppError(502, 'Email delivery failed.');
  }
}

/** Send OTP email or log to console/logger if email is not configured. */
export async function sendOtpEmail({ to, otp, purpose }) {
  const subject = purpose === 'SIGNUP'
    ? 'Verify your email - Expert Connect'
    : 'Your Expert Connect login verification code';
  const text = `Your Expert Connect verification code is: ${otp}\n\nThis code will expire in 10 minutes. If you did not request this code, please ignore this email.`;

  if (emailConfigured()) {
    try {
      await sendEmail({ to, subject, text });
      logger.info({ to, purpose }, 'OTP email dispatched via Resend');
      return { delivered: true };
    } catch (err) {
      logger.error({ err, to }, 'Failed to deliver OTP email via Resend');
      if (env.isProd) throw err;
      // In non-prod, fallback to console log
      console.log(`\n========================================\n[EMAIL OTP FALLBACK] To: ${to}\nPurpose: ${purpose}\nCode: ${otp}\n========================================\n`);
      return { delivered: false, testOtp: otp };
    }
  } else {
    logger.info({ to, purpose, otp }, `[EMAIL OTP] Verification code for ${to}: ${otp}`);
    console.log(`\n========================================\n[EMAIL OTP] To: ${to}\nPurpose: ${purpose}\nCode: ${otp}\n========================================\n`);
    return { delivered: false, testOtp: otp };
  }
}
