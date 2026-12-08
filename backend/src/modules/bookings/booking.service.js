import { Booking, BookingHistory, Expert, Transaction } from '../../models/index.js';
import { env, testModeEnabled } from '../../config/env.js';
import { AppError, assert, isDuplicateKey } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { nowSec } from '../../utils/time.js';
import { formatDateTime, rupees } from '../../utils/text.js';
import { dateInZone } from '../../lib/zoned-time.js';
import { slotCells } from '../../lib/slots.js';
import { priceBooking } from '../../lib/pricing.js';
import { refundAmount, refundPercent } from '../../lib/refunds.js';
import { getSettings } from '../settings/settings.service.js';
import { completedSessionsInc, getExpertDoc } from '../experts/expert.service.js';
import { availableSlots } from '../experts/availability.service.js';
import { notify } from '../notifications/notification.service.js';
import { enqueueJob, scheduleReminders, skipReminders } from '../jobs/job.service.js';
import { hydrateBookings } from './booking.serializer.js';

export const addHistory = (bookingId, actorId, status, detail) =>
  BookingHistory.create({ bookingId, actorId: actorId ?? null, status, detail });

/** Free the slot of unpaid holds whose 10-minute window has passed. Pass cells to limit to one expert's range. */
export const releaseExpiredHolds = ({ expertId, cells } = {}) =>
  Booking.updateMany(
    {
      status: 'PENDING_PAYMENT',
      holdsSlot: true,
      expiresAt: { $lte: nowSec() },
      ...(expertId ? { expertId } : {}),
      ...(cells ? { slotKeys: { $in: cells } } : {}),
    },
    { $set: { holdsSlot: false } },
  );

/** Load a booking and check the caller may see it: the customer, the expert, or an admin. */
export async function loadAuthorized(bookingId, user) {
  assert(isId(bookingId), 'Booking not found.', 404);
  const booking = await Booking.findById(bookingId);
  assert(booking, 'Booking not found.', 404);
  const expert = await Expert.findById(booking.expertId).select('userId slug').lean();
  const isHost = user.role === 'HOST' && String(booking.hostId) === user.id;
  const allowed = user.role === 'ADMIN' || isHost || String(booking.customerId) === user.id || String(expert?.userId) === user.id;
  assert(allowed, 'This booking belongs to another account.', 403);
  return { booking, expert };
}

export async function getBookingView(bookingId, user) {
  const { booking } = await loadAuthorized(bookingId, user);
  return (await hydrateBookings([booking.toObject()], user))[0];
}

export async function listBookingsFor(user, { expertId, limit = 500 } = {}) {
  const filter = user.role === 'ADMIN' ? {} : expertId ? { expertId } : { customerId: user.id };
  const rows = await Booking.find(filter).sort({ startAt: -1 }).limit(limit).lean();
  return hydrateBookings(rows, user);
}

// ── Create ────────────────────────────────────────────────────────────────

export async function createBooking(user, input) {
  assert(user.role === 'CUSTOMER', 'Use a customer account to book a session.', 403);
  const expert = await getExpertDoc(input.expertId);
  assert(expert, 'Expert is not available.', 404);
  const service = expert.services.find((s) => s.enabled && String(s._id) === input.serviceId);
  assert(service, 'Service not found.', 404);

  const slots = await availableSlots({
    expertId: input.expertId,
    serviceId: input.serviceId,
    date: dateInZone(input.start, expert.timezone),
  });
  assert(slots.some((s) => s.start === input.start), 'That time is no longer available. Please choose another.', 409);

  const now = nowSec();
  const holds = await Booking.countDocuments({ customerId: user.id, status: 'PENDING_PAYMENT', expiresAt: { $gt: now } });
  assert(holds < env.MAX_PENDING_HOLDS_PER_CUSTOMER, 'You have several unpaid reservations. Complete or cancel one first.', 429);

  const settings = await getSettings();
  const pricing = priceBooking({
    price: service.price,
    feeBps: settings.feeBps,
    taxBps: settings.taxBps,
    commissionBps: expert.commissionBps ?? settings.commissionBps,
  });
  const mode = testModeEnabled() ? 'TEST' : 'LIVE';
  const endAt = input.start + service.duration * 60;
  const cells = slotCells(input.start, endAt);
  await releaseExpiredHolds({ expertId: expert._id, cells });

  let booking;
  try {
    booking = await Booking.create({
      customerId: user.id,
      expertId: expert._id,
      serviceId: service._id,
      serviceTitle: service.title,
      startAt: input.start,
      endAt,
      status: 'PENDING_PAYMENT',
      note: input.note,
      ...pricing,
      expiresAt: now + env.PENDING_HOLD_MINUTES * 60,
      paymentMode: mode,
      slotKeys: cells,
      holdsSlot: true,
    });
  } catch (err) {
    // The unique (expert, cell) index rejected it: someone else holds one of these 15-minute cells.
    if (isDuplicateKey(err)) throw new AppError(409, 'Another customer just reserved that time. Please choose another slot.');
    throw err;
  }
  try {
    await Transaction.create({ bookingId: booking._id, customerId: user.id, amount: pricing.total, status: 'PENDING', mode });
    await addHistory(booking._id, user.id, 'PENDING_PAYMENT', `Slot held for ${env.PENDING_HOLD_MINUTES} minutes`);
  } catch (err) {
    await Promise.all([Booking.deleteOne({ _id: booking._id }), Transaction.deleteOne({ bookingId: booking._id })]);
    throw err;
  }
  return getBookingView(String(booking._id), user);
}

// ── Cancel / reschedule / complete ────────────────────────────────────────

export async function changeBooking(user, bookingId, input) {
  const { booking, expert } = await loadAuthorized(bookingId, user);
  const expertUserId = String(expert?.userId);
  const parties = [String(booking.customerId), expertUserId];

  if (input.action === 'reschedule') await reschedule(user, booking, input, parties);
  else if (input.action === 'cancel') await cancel(user, booking, input, parties, expertUserId);
  else await complete(user, booking, parties, expertUserId);

  return getBookingView(bookingId, user);
}

async function reschedule(user, booking, input, parties) {
  assert(['CONFIRMED', 'RESCHEDULED'].includes(booking.status), 'Only confirmed sessions can be rescheduled.');
  const settings = await getSettings();
  assert(
    user.role === 'ADMIN' || booking.startAt - nowSec() >= settings.rescheduleHours * 3600,
    'The rescheduling window has closed.',
  );
  assert(input.start, 'Choose a new time.');
  const expert = await getExpertDoc(String(booking.expertId), { publicOnly: false });
  assert(expert, 'Expert not found.');

  const slots = await availableSlots({
    expertId: String(booking.expertId),
    serviceId: String(booking.serviceId),
    date: dateInZone(input.start, expert.timezone),
    excludeBookingId: String(booking._id),
  });
  assert(slots.some((s) => s.start === input.start), 'That slot is unavailable.', 409);

  const oldStart = booking.startAt;
  const endAt = input.start + (booking.endAt - booking.startAt);
  let updated;
  try {
    // Swapping slotKeys in one write lets the unique index reject the move if the new cells are taken.
    updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: booking.status, startAt: oldStart },
      { $set: { startAt: input.start, endAt, status: 'RESCHEDULED', calendarStatus: 'PENDING', slotKeys: slotCells(input.start, endAt), holdsSlot: true } },
      { new: true },
    );
  } catch (err) {
    if (isDuplicateKey(err)) throw new AppError(409, 'That time was just booked. Choose another.');
    throw err;
  }
  assert(updated, 'This booking changed. Refresh and try again.', 409);

  await addHistory(booking._id, user.id, 'RESCHEDULED', `${formatDateTime(oldStart)} → ${formatDateTime(input.start)}`);
  await enqueueJob('CALENDAR', booking._id, nowSec(), { reset: true });
  await scheduleReminders(updated, { reset: true });
  if (booking.paymentMode === 'LIVE') await enqueueJob('EMAIL_RESCHEDULE', booking._id, nowSec(), { reset: true });
  await notify(parties, {
    type: 'booking.rescheduled',
    title: 'Session rescheduled',
    body: `Your session is now on ${formatDateTime(input.start)}.`,
    bookingId: booking._id,
    dedupeKey: `resched:${booking._id}:${input.start}`,
  });
}

async function cancel(user, booking, input, parties, expertUserId) {
  assert(['PENDING_PAYMENT', 'CONFIRMED', 'RESCHEDULED'].includes(booking.status), 'This booking cannot be cancelled.');
  const settings = await getSettings();
  const actor = user.role === 'ADMIN' ? 'ADMIN' : user.id === expertUserId ? 'EXPERT' : 'CUSTOMER';
  const status = { ADMIN: 'CANCELLED_BY_ADMIN', EXPERT: 'CANCELLED_BY_EXPERT', CUSTOMER: 'CANCELLED_BY_USER' }[actor];

  // Only one of "cancel" and "payment confirmed" can win this conditional update.
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status },
    { $set: { status, holdsSlot: false } },
    { new: true },
  );
  assert(updated, 'This booking changed. Refresh and try again.', 409);

  const tx = await Transaction.findOne({ bookingId: booking._id });
  const paid = tx?.status === 'SUCCESSFUL';
  const percent = refundPercent({ actor, hoursUntilStart: (booking.startAt - nowSec()) / 3600, settings });
  const refund = paid ? refundAmount(booking.total, percent) : 0;

  if (paid && refund > 0) {
    tx.refundAmount = refund;
    tx.status = tx.mode === 'TEST' ? 'REFUNDED' : 'REFUND_PENDING';
    await tx.save();
    if (tx.mode === 'LIVE') await enqueueJob('REFUND', booking._id);
  } else if (tx && ['PENDING', 'PROCESSING'].includes(tx.status)) {
    tx.status = 'CANCELLED'; // unpaid; a late payment is refunded automatically by the payment service
    await tx.save();
  }

  await addHistory(booking._id, user.id, status, `${input.reason || 'Cancelled'}${paid ? `; refund ${rupees(refund)}` : ''}`);
  await skipReminders(booking._id);
  if (booking.calendarEventId) await enqueueJob('CALENDAR', booking._id, nowSec(), { reset: true });
  if (paid && booking.paymentMode === 'LIVE') await enqueueJob('EMAIL_CANCELLATION', booking._id, nowSec(), { reset: true });

  await notify(parties, {
    type: 'booking.cancelled',
    title: 'Session cancelled',
    body: paid && refund ? `The session was cancelled. A refund of ${rupees(refund)} is on its way.` : 'The session was cancelled.',
    bookingId: booking._id,
    dedupeKey: `cancel:${booking._id}`,
  });
}

async function complete(user, booking, parties, expertUserId) {
  assert(user.role === 'ADMIN' || user.id === expertUserId, 'Only the expert can complete this session.', 403);
  assert(['CONFIRMED', 'RESCHEDULED'].includes(booking.status) && booking.endAt <= nowSec(), 'Only a finished session can be marked complete.');
  await markCompleted(booking, user.id, 'Session completed', parties);
}

/** Shared by manual completion and the auto-complete sweep. */
export async function markCompleted(booking, actorId, detail, parties) {
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: { $in: ['CONFIRMED', 'RESCHEDULED'] } },
    { $set: { status: 'COMPLETED', holdsSlot: false } },
    { new: true },
  );
  if (!updated) return false;
  await completedSessionsInc(booking.expertId);
  await addHistory(booking._id, actorId, 'COMPLETED', detail);
  await notify([parties[0]], {
    type: 'booking.completed',
    title: 'How was your session?',
    body: 'Your session is complete. Leave a review to help others choose.',
    bookingId: booking._id,
    dedupeKey: `completed:${booking._id}`,
  });
  return true;
}

/** Sessions nobody marked complete are completed after AUTO_COMPLETE_AFTER_HOURS so the customer can review. */
export async function autoCompleteSessions() {
  if (!env.AUTO_COMPLETE_AFTER_HOURS) return 0;
  const cutoff = nowSec() - env.AUTO_COMPLETE_AFTER_HOURS * 3600;
  const due = await Booking.find({ status: { $in: ['CONFIRMED', 'RESCHEDULED'] }, endAt: { $lte: cutoff } }).limit(100).lean();
  let done = 0;
  for (const b of due) {
    const expert = await Expert.findById(b.expertId).select('userId').lean();
    if (await markCompleted(b, null, 'Completed automatically', [String(b.customerId), String(expert?.userId)])) done++;
  }
  return done;
}
