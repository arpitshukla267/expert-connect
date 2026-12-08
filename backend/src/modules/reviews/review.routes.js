import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { createReview } from './review.service.js';

const router = Router();

const reviewInput = z.object({
  bookingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().min(10).max(2000),
});

router.post(
  '/reviews',
  requireAuth('CUSTOMER'),
  body(reviewInput),
  asyncHandler(async (req, res) => {
    await createReview(req.user, req.body);
    send(res, { ok: true });
  }),
);

export default router;
