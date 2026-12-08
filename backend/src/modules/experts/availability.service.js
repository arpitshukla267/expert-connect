import { Booking } from '../../models/index.js';
import { env } from '../../config/env.js';
import { assert } from '../../utils/errors.js';
import { isId, oid } from '../../utils/ids.js';
import { nowSec } from '../../utils/time.js';
import { generateSlots } from '../../lib/slots.js';
import { isDateString, startOfDay } from '../../lib/zoned-time.js';
import { getExpertDoc } from './expert.service.js';

/**
 * Open start times for one day. A slot is open when it falls inside the expert's weekly availability, the date is
 * not blocked, it is far enough in the future, and it does not overlap a paid booking or an unexpired payment hold.
 * `excludeBookingId` lets a booking being rescheduled ignore its own current slot.
 */
export async function availableSlots({ expertId, serviceId, date, excludeBookingId }) {
  assert(isDateString(date), 'Choose a valid date.');
  const expert = await getExpertDoc(expertId);
  assert(expert, 'Expert is not available.', 404);
  const service = isId(serviceId) ? expert.services.find((s) => s.enabled && String(s._id) === serviceId) : null;
  assert(service, 'Choose an available service.');

  const now = nowSec();
  const dayStart = startOfDay(date, expert.timezone);
  assert(dayStart !== null && dayStart > now - 86_400 && dayStart < now + 86_400 * 91, 'Choose a date within the next 90 days.');

  const busy = await Booking.find({
    expertId: expert._id,
    ...(isId(excludeBookingId) ? { _id: { $ne: oid(excludeBookingId) } } : {}),
    startAt: { $lt: dayStart + 172_800 },
    endAt: { $gt: dayStart - 86_400 },
    $or: [{ status: { $in: ['CONFIRMED', 'RESCHEDULED'] } }, { status: 'PENDING_PAYMENT', expiresAt: { $gt: now } }],
  })
    .select('startAt endAt')
    .lean();

  return generateSlots({
    date,
    timezone: expert.timezone,
    availability: expert.availability,
    durationMinutes: service.duration,
    blocked: expert.blockedDates.some((b) => b.date === date),
    busy: busy.map((b) => ({ start: b.startAt, end: b.endAt })),
    nowSec: now,
    leadSeconds: env.BOOKING_LEAD_MINUTES * 60,
  });
}
