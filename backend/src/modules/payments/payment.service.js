import { Booking, BookingHistory, Expert, Transaction, User, WebhookEvent } from '../../models/index.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError, assert, isDuplicateKey } from '../../utils/errors.js';
import { nowSec } from '../../utils/time.js';
import { formatDateTime } from '../../utils/text.js';
import { verifyCheckoutSignature, verifyWebhookSignature } from '../../lib/razorpay-signature.js';
import { razorpay } from '../../integrations/razorpay.js';
import { addHistory, loadAuthorized } from '../bookings/booking.service.js';
import { notify } from '../notifications/notification.service.js';
import { enqueueJob, scheduleReminders } from '../jobs/job.service.js';
import { kickWorker } from '../jobs/job.runner.js';

const adminIds = async () => (await User.find({ role: 'ADMIN', disabled: false }).select('_id').lean()).map((u) => u._id);
const pushEvent = (type, ref, detail) => ({ $push: { events: { $each: [{ type, ref, detail }], $slice: -30 } } });

// ── Step 1: order ─────────────────────────────────────────────────────────

/** Create (or reuse) the Razorpay order for an unpaid booking. The amount always comes from our database. */
export async function createOrder(user, bookingId) {
  const { booking } = await loadAuthorized(bookingId, user);
  assert(String(booking.customerId) === user.id, 'Only the customer can pay for this booking.', 403);
  assert(booking.status === 'PENDING_PAYMENT' && booking.expiresAt > nowSec(), 'This reservation has expired.', 409);
  assert(booking.paymentMode === 'LIVE', 'Use local test checkout for this reservation.');

  let tx = await Transaction.findOne({ bookingId: booking._id });
  assert(tx, 'Payment record missing.', 500);
  if (!tx.razorpayOrderId) {
    const order = await razorpay.createOrder({ amount: booking.total, receipt: String(booking._id), notes: { bookingId: String(booking._id) } });
    assert(typeof order.id === 'string', 'Invalid payment provider response.', 502);
    // If two requests race, only the first order id is kept; the other order is simply never used.
    tx =
      (await Transaction.findOneAndUpdate(
        { _id: tx._id, razorpayOrderId: { $exists: false } },
        { $set: { razorpayOrderId: order.id, status: 'PROCESSING' }, ...pushEvent('order.created', order.id) },
        { new: true },
      )) ?? (await Transaction.findById(tx._id));
  }
  return { orderId: tx.razorpayOrderId, keyId: env.RAZORPAY_KEY_ID, amount: booking.total, currency: 'INR' };
}

// ── Step 2: confirmation (checkout callback and webhook both land here) ───

/**
 * Turn a captured payment into a confirmed booking. Idempotent: safe to call from the browser callback and from
 * every webhook redelivery. If the payment can no longer be honoured (cancelled, slot taken, session already
 * started) the customer is refunded automatically instead of being left with a charge and no session.
 * @returns {Promise<'confirmed'|'already'|'refunding'>}
 */
export async function settlePayment({ bookingId, paymentId, method, mode = 'LIVE' }) {
  const tx = await Transaction.findOne({ bookingId });
  assert(tx, 'Payment record missing.', 404);
  assert(tx.mode === mode, 'Payment mode mismatch.');
  if (tx.status === 'SUCCESSFUL') return 'already';
  if (['REFUND_PENDING', 'REFUNDED'].includes(tx.status) && tx.razorpayPaymentId === paymentId) return 'refunding';

  let booking = null;
  let conflict = false;
  try {
    // Atomic: only a booking that is still waiting for payment can become CONFIRMED. If the hold already expired,
    // setting holdsSlot=true re-claims the slot, and the unique index refuses if another customer took it.
    booking = await Booking.findOneAndUpdate(
      { _id: bookingId, status: 'PENDING_PAYMENT', total: tx.amount, paymentMode: mode, startAt: { $gt: nowSec() } },
      { $set: { status: 'CONFIRMED', holdsSlot: true, calendarStatus: 'PENDING' } },
      { new: true },
    );
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    conflict = true;
  }
  if (!booking && !conflict) {
    // A previous attempt may have confirmed the booking and crashed before finishing; resume instead of refunding.
    const existing = await Booking.findById(bookingId);
    if (existing && ['CONFIRMED', 'RESCHEDULED', 'COMPLETED'].includes(existing.status)) booking = existing;
  }
  if (!booking) return refundUnhonoured(tx, paymentId, method, conflict ? 'slot_taken' : 'booking_not_payable');

  await Transaction.updateOne(
    { _id: tx._id },
    { $set: { status: 'SUCCESSFUL', razorpayPaymentId: paymentId, method, capturedAt: new Date() }, ...pushEvent('payment.captured', paymentId) },
  );
  const alreadyLogged = await BookingHistory.exists({ bookingId, status: 'CONFIRMED' });
  if (!alreadyLogged) await addHistory(bookingId, null, 'CONFIRMED', 'Payment verified');

  // In test mode, create a mock Google Meet link so it is immediately ready in the pool
  if (mode === 'TEST') {
    await Booking.updateOne(
      { _id: bookingId, meetLink: null },
      { $set: { meetLink: `https://meet.google.com/exp-${String(bookingId).slice(-4)}-test`, calendarStatus: 'READY' } },
    );
  }
  // Everything after the payment is a background job, so a Google or email outage never blocks confirmation.
  await enqueueJob('CALENDAR', bookingId);
  if (mode === 'LIVE') await enqueueJob('EMAIL_CONFIRMATION', bookingId);
  await scheduleReminders(booking);

  const expert = await Expert.findById(booking.expertId).select('userId').lean();
  await notify([String(booking.customerId), String(expert?.userId)], {
    type: 'booking.confirmed',
    title: 'Booking confirmed',
    body: `${booking.serviceTitle} on ${formatDateTime(booking.startAt)} is confirmed. Your Google Meet link will appear on the booking page.`,
    bookingId,
    dedupeKey: `confirmed:${bookingId}`,
  });
  kickWorker(); // create the Meet link right away instead of waiting for the next worker tick
  return 'confirmed';
}

async function refundUnhonoured(tx, paymentId, method, reason) {
  logger.warn({ bookingId: String(tx.bookingId), reason }, 'Payment received that cannot be honoured; refunding');
  await Transaction.updateOne(
    { _id: tx._id },
    {
      $set: { status: 'REFUND_PENDING', razorpayPaymentId: paymentId, method, capturedAt: new Date(), refundAmount: tx.amount, note: `Auto-refund: ${reason}` },
      ...pushEvent('refund.scheduled', paymentId, reason),
    },
  );
  await enqueueJob('REFUND', tx.bookingId);
  await notify([String(tx.customerId)], {
    type: 'payment.refund',
    title: 'Payment will be refunded',
    body: 'Your payment arrived after the reservation could no longer be held, so it is being refunded in full. Please book again.',
    bookingId: tx.bookingId,
    dedupeKey: `late:${tx.bookingId}`,
  });
  await notify(await adminIds(), {
    type: 'payment.review',
    title: 'Late payment refunded automatically',
    body: `Booking ${tx.bookingId}: ${reason}.`,
    bookingId: tx.bookingId,
    dedupeKey: `late-admin:${tx.bookingId}`,
  });
  kickWorker();
  return 'refunding';
}

/** Browser callback after Razorpay Checkout. Verifies the signature, then confirms with Razorpay itself. */
export async function verifyCheckout(user, input) {
  const { booking } = await loadAuthorized(input.bookingId, user);
  assert(String(booking.customerId) === user.id, 'Only the booking customer can verify payment.', 403);
  const tx = await Transaction.findOne({ bookingId: booking._id });
  assert(tx?.razorpayOrderId === input.razorpay_order_id, 'Order does not match the booking.');
  assert(
    verifyCheckoutSignature({
      orderId: tx.razorpayOrderId,
      paymentId: input.razorpay_payment_id,
      signature: input.razorpay_signature,
      secret: env.RAZORPAY_KEY_SECRET,
    }),
    'Payment signature is invalid.',
  );

  let payment = await razorpay.fetchPayment(input.razorpay_payment_id);
  if (payment.status === 'authorized') payment = await razorpay.capturePayment(payment.id, tx.amount); // manual-capture accounts
  assert(
    payment.order_id === tx.razorpayOrderId && payment.amount === tx.amount && payment.currency === 'INR' && payment.status === 'captured',
    'Payment has not been captured or its details do not match.',
    409,
  );
  const result = await settlePayment({ bookingId: booking._id, paymentId: payment.id, method: payment.method });
  if (result === 'refunding') throw new AppError(409, 'The reservation expired before payment completed. Your payment is being refunded.');
}

/** Local development checkout (LOCAL_TEST_MODE). Never reachable in production. */
export async function testCheckout(user, bookingId) {
  assert(env.LOCAL_TEST_MODE && !env.isProd, 'Local test checkout is unavailable.', 404);
  const { booking } = await loadAuthorized(bookingId, user);
  assert(String(booking.customerId) === user.id && booking.paymentMode === 'TEST', 'Test checkout is unavailable for this booking.', 403);
  const result = await settlePayment({ bookingId: booking._id, paymentId: `test_${booking._id}`, method: 'test', mode: 'TEST' });
  if (result === 'refunding') throw new AppError(409, 'The reservation expired. Please book again.');
}

// ── Webhook ───────────────────────────────────────────────────────────────

/**
 * Razorpay webhook. `rawBody` is the exact request bytes; the signature is only valid over those bytes.
 * Returns normally for events we deliberately ignore (so Razorpay stops retrying) and throws for transient
 * failures (so Razorpay retries).
 */
export async function handleWebhook({ rawBody, signature, eventId }) {
  assert(env.RAZORPAY_WEBHOOK_SECRET, 'Payment webhook is not configured.', 503);
  assert(Buffer.isBuffer(rawBody), 'Invalid webhook.');
  assert(verifyWebhookSignature({ rawBody, signature, secret: env.RAZORPAY_WEBHOOK_SECRET }), 'Invalid webhook signature.');

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Invalid webhook.');
  }
  if (eventId && (await WebhookEvent.exists({ eventId }))) return { received: true, duplicate: true };

  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;

  if (event.event === 'payment.captured' && payment) {
    const tx = await Transaction.findOne({ razorpayOrderId: payment.order_id });
    if (tx) {
      const matches = payment.amount === tx.amount && payment.currency === 'INR';
      if (!matches) logger.error({ orderId: payment.order_id }, 'Webhook amount or currency mismatch; ignoring');
      else await settlePayment({ bookingId: tx.bookingId, paymentId: payment.id, method: payment.method });
    }
  } else if (event.event === 'payment.failed' && payment) {
    const tx = await Transaction.findOne({ razorpayOrderId: payment.order_id });
    if (tx && tx.status !== 'SUCCESSFUL') {
      await Transaction.updateOne(
        { _id: tx._id },
        { $inc: { failedAttempts: 1 }, $set: { lastFailure: String(payment.error_description ?? payment.error_code ?? 'failed').slice(0, 300) }, ...pushEvent('payment.failed', payment.id) },
      );
      await notify([String(tx.customerId)], {
        type: 'payment.failed',
        title: 'Payment failed',
        body: 'Your payment did not go through. You can try again while the reservation is held.',
        bookingId: tx.bookingId,
        dedupeKey: `failed:${payment.id}`,
      });
    }
  } else if (event.event === 'refund.processed' && refund) {
    const tx = await Transaction.findOne({ razorpayPaymentId: refund.payment_id });
    if (tx) await Transaction.updateOne({ _id: tx._id }, { $set: { status: 'REFUNDED', razorpayRefundId: refund.id }, ...pushEvent('refund.processed', refund.id) });
  } else if (event.event === 'refund.failed' && refund) {
    const tx = await Transaction.findOne({ razorpayPaymentId: refund.payment_id });
    if (tx) {
      await Transaction.updateOne({ _id: tx._id }, { $set: { status: 'REVIEW_REQUIRED', note: 'Refund failed at Razorpay' }, ...pushEvent('refund.failed', refund.id) });
      await notify(await adminIds(), { type: 'payment.review', title: 'Refund failed', body: `Booking ${tx.bookingId} needs a manual refund.`, bookingId: tx.bookingId, dedupeKey: `refund-failed:${refund.id}` });
    }
  }

  if (eventId) await WebhookEvent.create({ eventId, event: event.event ?? 'unknown' }).catch((err) => { if (!isDuplicateKey(err)) throw err; });
  return { received: true };
}
