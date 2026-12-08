import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { createOrder, handleWebhook, testCheckout, verifyCheckout } from './payment.service.js';

const router = Router();
const bookingOnly = z.object({ bookingId: z.string().min(1) });

router.post('/payments/order', requireAuth('CUSTOMER'), body(bookingOnly), asyncHandler(async (req, res) => send(res, await createOrder(req.user, req.body.bookingId))));

router.post(
  '/payments/verify',
  requireAuth('CUSTOMER'),
  body(
    bookingOnly.extend({
      razorpay_payment_id: z.string().max(100),
      razorpay_order_id: z.string().max(100),
      razorpay_signature: z.string().max(200),
    }),
  ),
  asyncHandler(async (req, res) => {
    await verifyCheckout(req.user, req.body);
    send(res, { ok: true });
  }),
);

router.post(
  '/payments/test',
  requireAuth('CUSTOMER'),
  body(bookingOnly),
  asyncHandler(async (req, res) => {
    await testCheckout(req.user, req.body.bookingId);
    send(res, { ok: true });
  }),
);

/** Mounted separately in app.js with a raw body parser; it is not covered by cookie auth or the CSRF origin check. */
export const webhookHandler = asyncHandler(async (req, res) => {
  send(
    res,
    await handleWebhook({
      rawBody: req.body,
      signature: req.get('x-razorpay-signature') ?? '',
      eventId: req.get('x-razorpay-event-id') ?? undefined,
    }),
  );
});

export default router;
