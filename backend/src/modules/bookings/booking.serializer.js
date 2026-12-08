import { Expert, Review, Transaction, User } from '../../models/index.js';
import { MEET_VISIBLE } from '../../constants.js';
import { toSec } from '../../utils/time.js';

/** Load names, slugs, payment status and review ids for many bookings in four queries (no N+1). */
export async function hydrateBookings(docs, viewer) {
  if (!docs.length) return [];
  const ids = docs.map((b) => b._id);
  const [customers, experts, txs, reviews] = await Promise.all([
    User.find({ _id: { $in: [...new Set(docs.map((b) => String(b.customerId)))] } }).select('name').lean(),
    Expert.find({ _id: { $in: [...new Set(docs.map((b) => String(b.expertId)))] } }).select('slug userId').populate('userId', 'name').lean(),
    Transaction.find({ bookingId: { $in: ids } }).select('bookingId status').lean(),
    Review.find({ bookingId: { $in: ids } }).select('bookingId').lean(),
  ]);
  const byId = (rows, key = '_id') => new Map(rows.map((r) => [String(r[key]), r]));
  const cMap = byId(customers), eMap = byId(experts), tMap = byId(txs, 'bookingId'), rMap = byId(reviews, 'bookingId');

  const isAdmin = viewer?.role === 'ADMIN';
  const hidesCommission = viewer?.role === 'CUSTOMER';
  return docs.map((b) => {
    const expert = eMap.get(String(b.expertId));
    return {
      id: String(b._id),
      customer_id: String(b.customerId),
      expert_id: String(b.expertId),
      service_id: String(b.serviceId),
      start_at: b.startAt,
      end_at: b.endAt,
      status: b.status,
      note: b.note,
      amount: b.amount,
      fee: b.fee,
      tax: b.tax,
      total: b.total,
      commission: hidesCommission ? 0 : b.commission,
      expires_at: b.expiresAt,
      payment_mode: b.paymentMode,
      // The Meet link only exists, and is only shown, once the booking is paid.
      meet_link: MEET_VISIBLE.includes(b.status) ? b.meetLink : null,
      calendar_event_id: isAdmin ? b.calendarEventId : null,
      calendar_status: b.calendarStatus,
      created_at: toSec(b.createdAt),
      updated_at: toSec(b.updatedAt),
      expert_name: expert?.userId?.name ?? '',
      expert_slug: expert?.slug ?? '',
      customer_name: cMap.get(String(b.customerId))?.name ?? '',
      service_title: b.serviceTitle,
      host_id: b.hostId ? String(b.hostId) : null,
      payment_status: tMap.get(String(b._id))?.status,
      review_id: rMap.has(String(b._id)) ? String(rMap.get(String(b._id))._id) : undefined,
    };
  });
}
