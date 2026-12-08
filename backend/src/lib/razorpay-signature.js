import { hmacSha256Hex, safeEqual } from './security.js';

/** Signature returned to the browser by Razorpay Checkout: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature({ orderId, paymentId, signature, secret }) {
  if (!secret || !signature) return false;
  return safeEqual(hmacSha256Hex(`${orderId}|${paymentId}`, secret), signature);
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook_secret). `rawBody` must be the untouched bytes. */
export function verifyWebhookSignature({ rawBody, signature, secret }) {
  if (!secret || !signature) return false;
  return safeEqual(hmacSha256Hex(rawBody, secret), signature);
}
