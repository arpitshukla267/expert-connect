import { Booking, Transaction } from '../../models/index.js';
import { env, integrationFlags } from '../../config/env.js';
import { AppError, assert } from '../../utils/errors.js';
import { formatDateTime, rupees } from '../../utils/text.js';
import { razorpay } from '../../integrations/razorpay.js';
import { deleteEvent, upsertMeetEvent } from '../../integrations/google-calendar.js';
import { emailConfigured, sendEmail } from '../../integrations/mailer.js';
import { loadBookingContext } from '../bookings/booking.context.js';
import { notify } from '../notifications/notification.service.js';

const ACTIVE = ['CONFIRMED', 'RESCHEDULED'];

// ── Google Calendar / Meet ────────────────────────────────────────────────

async function calendarJob(job) {
  const ctx = await loadBookingContext(job.resourceId);
  assert(ctx, 'Booking missing.');
  const { booking, customer, expertUser } = ctx;
  if (booking.paymentMode === 'TEST') return 'skip'; // local test bookings never create real meetings

  if (booking.status.startsWith('CANCELLED')) {
    if (booking.calendarEventId && integrationFlags().calendar) await deleteEvent(booking.calendarEventId);
    await Booking.updateOne({ _id: booking._id }, { $set: { calendarStatus: 'CANCELLED', meetLink: null } });
    return 'done';
  }
  if (!ACTIVE.includes(booking.status)) return 'skip';

  const fail = async (err) => {
    if (!booking.meetLink) await Booking.updateOne({ _id: booking._id }, { $set: { calendarStatus: 'SETUP_REQUIRED' } });
    throw err;
  };
  if (!integrationFlags().calendar) return fail(new AppError(503, 'Google Calendar is not connected.'));

  let result;
  try {
    result = await upsertMeetEvent({
      eventId: String(booking._id), // deterministic: a retried job can never create a second meeting
      hasMeeting: Boolean(booking.meetLink),
      bookingId: String(booking._id),
      startAt: booking.startAt,
      endAt: booking.endAt,
      summary: `ExpertConnect consultation · ${booking.serviceTitle}`,
      description: `Booking ${booking._id}`,
      attendees: [customer?.email, expertUser?.email].filter(Boolean),
    });
  } catch (err) {
    return fail(err);
  }
  await Booking.updateOne(
    { _id: booking._id },
    { $set: { calendarEventId: result.eventId, meetLink: result.link ?? booking.meetLink, calendarStatus: result.link || booking.meetLink ? 'READY' : 'PENDING' } },
  );
  if (!result.link && !booking.meetLink) throw new AppError(503, 'Google is still preparing the meeting. Retry shortly.');

  await notify([String(booking.customerId), String(expertUser?._id)], {
    type: 'meet.ready',
    title: 'Your Google Meet link is ready',
    body: `Join your session on ${formatDateTime(booking.startAt)} from the booking page.`,
    bookingId: booking._id,
    dedupeKey: `meet:${booking._id}:${booking.startAt}`,
  });
  return 'done';
}

// ── Email ─────────────────────────────────────────────────────────────────

function emailBody(kind, ctx, recipient, extra = '') {
  const { booking, customer, expertUser } = ctx;
  const other = String(recipient._id) === String(expertUser?._id) ? customer?.name : expertUser?.name;
  const when = formatDateTime(booking.startAt, 'Asia/Kolkata');
  const link = booking.meetLink ? `Join on Google Meet: ${booking.meetLink}` : 'Your Google Meet link will appear on the booking page.';
  const lines = {
    CONFIRMATION: [`Your consultation is confirmed.`, `With: ${other}`, `Session: ${booking.serviceTitle}`, `When: ${when} (IST)`, link],
    RESCHEDULE: [`Your consultation has been rescheduled.`, `With: ${other}`, `New time: ${when} (IST)`, link],
    CANCELLATION: [`Your consultation on ${when} (IST) with ${other} was cancelled.`, extra].filter(Boolean),
    REMINDER: [`Reminder: your consultation with ${other} starts ${extra}.`, `When: ${when} (IST)`, link],
  }[kind];
  const subject = {
    CONFIRMATION: 'Your consultation is confirmed',
    RESCHEDULE: 'Your consultation was rescheduled',
    CANCELLATION: 'Your consultation was cancelled',
    REMINDER: 'Your consultation is coming up',
  }[kind];
  return { subject, text: `${lines.join('\n')}\n\nBooking: ${booking._id}\n${env.APP_URL}/bookings/${booking._id}` };
}

async function sendBookingEmails(job, kind, extra) {
  const ctx = await loadBookingContext(job.resourceId);
  assert(ctx, 'Booking missing.');
  if (ctx.booking.paymentMode === 'TEST' || !emailConfigured()) return 'skip';
  const cancelled = ctx.booking.status.startsWith('CANCELLED');
  if (kind !== 'CANCELLATION' && !ACTIVE.includes(ctx.booking.status)) return 'skip';
  if (kind === 'CANCELLATION' && !cancelled) return 'skip';

  // One email per person, so neither sees the other's address in the headers.
  for (const person of [ctx.customer, ctx.expertUser].filter((p) => p?.email)) {
    const { subject, text } = emailBody(kind, ctx, person, extra);
    await sendEmail({ to: person.email, subject, text, idempotencyKey: `${job.type}-${ctx.booking._id}-${ctx.booking.startAt}-${person._id}` });
  }
  return 'done';
}

const REMINDER_TEXT = { 86400: 'in 24 hours', 3600: 'in 1 hour', 600: 'in 10 minutes' };

async function reminderJob(job) {
  const ctx = await loadBookingContext(job.resourceId);
  assert(ctx, 'Booking missing.');
  if (!ACTIVE.includes(ctx.booking.status)) return 'skip';
  const text = REMINDER_TEXT[job.type.split('_')[1]] ?? 'soon';
  await notify([String(ctx.booking.customerId), String(ctx.expertUser?._id)], {
    type: 'session.reminder',
    title: 'Session reminder',
    body: `${ctx.booking.serviceTitle} starts ${text} (${formatDateTime(ctx.booking.startAt)}).`,
    bookingId: ctx.booking._id,
    dedupeKey: `${job.type}:${ctx.booking._id}:${ctx.booking.startAt}`,
  });
  return sendBookingEmails(job, 'REMINDER', text);
}

// ── Refund ────────────────────────────────────────────────────────────────

async function refundJob(job) {
  const tx = await Transaction.findOne({ bookingId: job.resourceId });
  assert(tx, 'Payment missing.');
  if (tx.status === 'REFUNDED') return 'done';
  assert(tx.status === 'REFUND_PENDING', 'Nothing to refund.');
  if (tx.mode === 'TEST') {
    await Transaction.updateOne({ _id: tx._id }, { $set: { status: 'REFUNDED' } });
    return 'done';
  }
  assert(tx.razorpayPaymentId, 'Payment missing.');

  // Refund calls are not idempotent at Razorpay, so adopt an existing refund before creating a new one.
  const existing = await razorpay.listRefunds(tx.razorpayPaymentId);
  const live = (existing.items ?? []).filter((r) => r.status !== 'failed');
  const refunded = live.reduce((sum, r) => sum + r.amount, 0);
  let refundId = live[0]?.id;
  if (refunded < tx.refundAmount) {
    const created = await razorpay.refund(tx.razorpayPaymentId, {
      amount: tx.refundAmount - refunded,
      receipt: String(tx.bookingId),
      notes: { bookingId: String(tx.bookingId) },
    });
    refundId = created.id;
  }
  await Transaction.updateOne({ _id: tx._id }, { $set: { status: 'REFUNDED', razorpayRefundId: refundId } });
  await notify([String(tx.customerId)], {
    type: 'payment.refund',
    title: 'Refund initiated',
    body: `A refund of ${rupees(tx.refundAmount)} has been started. It usually reaches your account in 5–7 working days.`,
    bookingId: tx.bookingId,
    dedupeKey: `refund:${tx.bookingId}`,
  });
  return 'done';
}

export function handlerFor(type) {
  if (type === 'CALENDAR') return calendarJob;
  if (type === 'EMAIL_CONFIRMATION') return (job) => sendBookingEmails(job, 'CONFIRMATION');
  if (type === 'EMAIL_RESCHEDULE') return (job) => sendBookingEmails(job, 'RESCHEDULE');
  if (type === 'EMAIL_CANCELLATION') return (job) => sendBookingEmails(job, 'CANCELLATION');
  if (type === 'REFUND') return refundJob;
  if (type.startsWith('REMINDER_')) return reminderJob;
  return null;
}
