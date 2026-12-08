import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword, hmacSha256Hex, safeEqual, sha256Hex } from '../../src/lib/security.js';
import { verifyCheckoutSignature, verifyWebhookSignature } from '../../src/lib/razorpay-signature.js';

test('password hashes verify, are salted, and reject wrong or malformed input', async () => {
  const a = await hashPassword('correct horse battery');
  const b = await hashPassword('correct horse battery');
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('correct horse battery', a), true);
  assert.equal(await verifyPassword('wrong password!!', a), false);
  assert.equal(await verifyPassword('anything', 'pbkdf2:100000:salt:hash'), false);
  assert.equal(await verifyPassword('anything', ''), false);
});

test('safeEqual handles equal, unequal and different-length strings', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
});

test('Razorpay checkout signature = HMAC_SHA256(order|payment, secret)', () => {
  const secret = 'rzp_secret';
  const signature = crypto.createHmac('sha256', secret).update('order_1|pay_1').digest('hex');
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature, secret }), true);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_2', signature, secret }), false);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature, secret: 'other' }), false);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: '', secret }), false);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature, secret: '' }), false);
});

test('Razorpay webhook signature is computed over the exact raw bytes', () => {
  const secret = 'whsec';
  const raw = Buffer.from('{"event":"payment.captured","payload":{}}');
  const signature = hmacSha256Hex(raw, secret);
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature, secret }), true);
  // Re-serialised JSON with different whitespace must NOT verify.
  const reformatted = Buffer.from(JSON.stringify(JSON.parse(raw.toString()), null, 2));
  assert.equal(verifyWebhookSignature({ rawBody: reformatted, signature, secret }), false);
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature: undefined, secret }), false);
  assert.equal(sha256Hex('x').length, 64);
});
