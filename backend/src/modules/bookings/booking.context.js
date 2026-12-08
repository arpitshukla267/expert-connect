import { Booking, Expert, User } from '../../models/index.js';
import { isId } from '../../utils/ids.js';

/** A booking with both participants loaded (used by background jobs). */
export async function loadBookingContext(bookingId) {
  if (!isId(String(bookingId))) return null;
  const booking = await Booking.findById(bookingId).lean();
  if (!booking) return null;
  const [customer, expert] = await Promise.all([
    User.findById(booking.customerId).select('name email').lean(),
    Expert.findById(booking.expertId).select('userId timezone slug').populate('userId', 'name email').lean(),
  ]);
  return { booking, customer, expert, expertUser: expert?.userId ?? null };
}
