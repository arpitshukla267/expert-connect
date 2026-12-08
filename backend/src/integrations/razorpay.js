import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, assert } from '../utils/errors.js';

const BASE = 'https://api.razorpay.com/v1';

async function call(path, { method = 'GET', body } = {}) {
  assert(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET, 'Payments need to be connected in the server settings.', 503);
  let response;
  try {
    response = await fetch(`${BASE}/${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    logger.error({ err, path }, 'Razorpay request failed to complete');
    throw new AppError(502, 'The payment provider could not complete the request. Please retry.');
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    logger.warn({ path, status: response.status, error: json?.error }, 'Razorpay returned an error');
    const err = new AppError(502, 'The payment provider could not complete the request. Please retry.');
    err.providerCode = json?.error?.code;
    err.providerStatus = response.status;
    throw err;
  }
  return json;
}

const enc = encodeURIComponent;

export const razorpay = {
  /** amount in paise */
  createOrder: ({ amount, receipt, notes }) => call('orders', { method: 'POST', body: { amount, currency: 'INR', receipt, notes } }),
  fetchPayment: (paymentId) => call(`payments/${enc(paymentId)}`),
  /** Only needed when the Razorpay account uses manual capture. */
  capturePayment: (paymentId, amount) => call(`payments/${enc(paymentId)}/capture`, { method: 'POST', body: { amount, currency: 'INR' } }),
  listRefunds: (paymentId) => call(`payments/${enc(paymentId)}/refunds`),
  refund: (paymentId, { amount, receipt, notes }) =>
    call(`payments/${enc(paymentId)}/refund`, { method: 'POST', body: { amount, speed: 'normal', receipt, notes } }),
};
