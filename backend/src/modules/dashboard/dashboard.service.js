import { Transaction, User } from '../../models/index.js';
import { integrationFlags } from '../../config/env.js';
import { toSec } from '../../utils/time.js';
import { deriveLedgerEntry } from '../../lib/ledger.js';
import { serializeAdminUser } from '../users/user.serializer.js';
import { getSettings, serializeSettings, viewerSeesCommission } from '../settings/settings.service.js';
import { listCategories } from '../catalog/catalog.service.js';
import { findExpertDocs, getOwnExpert, listBlockedDates, serializeExpert } from '../experts/expert.service.js';
import { listBookingsFor } from '../bookings/booking.service.js';
import { listNotifications } from '../notifications/notification.service.js';
import { listTickets } from '../tickets/ticket.service.js';
import { listAllReviews } from '../reviews/review.service.js';
import { listPasses, listWorkshops } from '../workshops/workshop.service.js';
import { listOpenJobs } from '../jobs/job.service.js';
import { buildHostDashboard } from '../host/host.service.js';
import { listHosts } from '../admin/admin.service.js';

const serializeTransaction = (t) => ({
  id: String(t._id),
  booking_id: String(t.bookingId),
  customer_id: String(t.customerId),
  amount: t.amount,
  currency: t.currency,
  status: t.status,
  mode: t.mode,
  method: t.method ?? null,
  razorpay_order_id: t.razorpayOrderId ?? null,
  razorpay_payment_id: t.razorpayPaymentId ?? null,
  refund_amount: t.refundAmount,
  failed_attempts: t.failedAttempts,
  created_at: toSec(t.createdAt),
});

/** Earnings table rows, derived from paid bookings. Read-only: there is no payout system. */
async function buildLedger(bookings, txs) {
  const txByBooking = new Map(txs.map((t) => [String(t.bookingId), t]));
  return bookings.flatMap((b) => {
    const entry = deriveLedgerEntry(
      { amount: b.amount, commission: b.commission, total: b.total, status: b.status },
      txByBooking.get(b.id),
    );
    return entry
      ? [{ id: b.id, booking_id: b.id, expert_id: b.expert_id, expert_name: b.expert_name, gross: entry.gross, commission: entry.commission, net: entry.net, status: entry.status, mode: b.payment_mode, created_at: b.created_at }]
      : [];
  });
}

/** Everything the dashboard page renders, scoped to the caller's role. */
export async function buildDashboard(user) {
  if (user.role === 'HOST') return buildHostDashboard(user);
  
  const isAdmin = user.role === 'ADMIN';
  const expert = user.role === 'EXPERT' ? await getOwnExpert(user.id) : null;

  const [settings, categories, bookings, notifications, tickets] = await Promise.all([
    getSettings(),
    listCategories(),
    listBookingsFor(user, { expertId: expert?.id }),
    listNotifications(user.id),
    listTickets(user),
  ]);
  const earningsVisible = isAdmin || Boolean(expert);
  const txs = earningsVisible && bookings.length ? await Transaction.find({ bookingId: { $in: bookings.map((b) => b.id) } }).lean() : [];

  const [experts, users, workshops, reviews, blocked, passes, jobs, recentTx, hosts] = await Promise.all([
    isAdmin ? findExpertDocs({}, { publicOnly: false }).then((d) => d.map(serializeExpert)) : [],
    isAdmin ? User.find().sort({ createdAt: -1 }).limit(500).lean().then((rows) => rows.map(serializeAdminUser)) : [],
    isAdmin ? listWorkshops({ publicOnly: false }) : expert ? listWorkshops({ filter: { expertId: expert.id }, publicOnly: false }) : [],
    isAdmin ? listAllReviews() : [],
    expert ? listBlockedDates(expert.id) : [],
    listPasses(user.id),
    isAdmin ? listOpenJobs() : [],
    isAdmin ? Transaction.find().sort({ createdAt: -1 }).limit(200).lean() : [],
    isAdmin ? listHosts() : [],
  ]);

  return {
    user,
    settings: serializeSettings(settings, { canSeeCommission: viewerSeesCommission(user) }),
    categories,
    expert,
    bookings,
    experts,
    users,
    hosts,
    ledger: earningsVisible ? await buildLedger(bookings, txs) : [],
    notifications,
    tickets,
    workshops,
    saved: [], // favourites are not part of this release
    reviews,
    blocked,
    passes,
    jobs,
    integrations: integrationFlags(),
    payouts: [], // no payout system in this release
    transactions: recentTx.map(serializeTransaction), // admin payments view (extra field; the UI ignores unknown keys)
  };
}
