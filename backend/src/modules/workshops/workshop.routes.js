import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { requireOwnExpert } from '../experts/expert.service.js';
import { bookWorkshop, createWorkshop } from './workshop.service.js';

const router = Router();

const workshopInput = z.object({
  title: z.string().min(5).max(160),
  description: z.string().min(30).max(4000),
  start_at: z.number().int().positive(),
  duration: z.number().int().min(15).max(480),
  price: z.number().int().min(0).max(10_000_000), // paise
  capacity: z.number().int().min(1).max(1000),
});

router.post(
  '/expert/workshops',
  requireAuth('EXPERT'),
  body(workshopInput),
  asyncHandler(async (req, res) => {
    await createWorkshop(await requireOwnExpert(req.user.id), req.body);
    send(res, { ok: true });
  }),
);

router.post(
  '/workshops/book',
  requireAuth(),
  body(z.object({ id: z.string().min(1) })),
  asyncHandler(async (req, res) => {
    await bookWorkshop(req.user, req.body);
    send(res, { ok: true });
  }),
);

export default router;
