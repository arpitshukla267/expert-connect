import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { integrationFlags } from '../../config/env.js';
import { BookingHistory, Transaction } from '../../models/index.js';
import { toSec } from '../../utils/time.js';
import { getExpertById } from '../experts/expert.service.js';
import { getSettings, serializeSettings, viewerSeesCommission } from '../settings/settings.service.js';
import { bookingActionInput, bookingInput } from './booking.validation.js';
import { changeBooking, createBooking, getBookingView, loadAuthorized } from './booking.service.js';

const router = Router();

router.post('/bookings', requireAuth(), body(bookingInput), asyncHandler(async (req, res) => send(res, await createBooking(req.user, req.body))));

// Booking detail page: the booking plus everything the page renders around it.
router.get(
  '/bookings/:id',
  requireAuth(),
  asyncHandler(async (req, res) => {
    const { booking } = await loadAuthorized(req.params.id, req.user);
    const [view, settings, expert, history, tx] = await Promise.all([
      getBookingView(req.params.id, req.user),
      getSettings(),
      getExpertById(String(booking.expertId), { publicOnly: false }),
      BookingHistory.find({ bookingId: booking._id }).sort({ createdAt: 1 }).lean(),
      Transaction.findOne({ bookingId: booking._id }).lean(),
    ]);
    send(res, {
      booking: view,
      settings: serializeSettings(settings, { canSeeCommission: viewerSeesCommission(req.user) }),
      expert,
      integrations: integrationFlags(),
      history: history.map((h) => ({ status: h.status, detail: h.detail, created_at: toSec(h.createdAt) })),
      payment: tx ? { status: tx.status, mode: tx.mode, refund_amount: tx.refundAmount } : null,
    });
  }),
);

router.post(
  '/bookings/:id/action',
  requireAuth(),
  body(bookingActionInput),
  asyncHandler(async (req, res) => send(res, await changeBooking(req.user, req.params.id, req.body))),
);

export default router;
