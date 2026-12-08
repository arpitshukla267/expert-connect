import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { createTicket, listTickets } from './ticket.service.js';

const router = Router();

router.post(
  '/tickets',
  requireAuth('CUSTOMER', 'EXPERT'),
  body(z.object({ subject: z.string().min(3).max(120), message: z.string().min(10).max(3000) })),
  asyncHandler(async (req, res) => {
    await createTicket(req.user, req.body);
    send(res, { ok: true });
  }),
);
router.get('/tickets', requireAuth(), asyncHandler(async (req, res) => send(res, await listTickets(req.user))));

export default router;
