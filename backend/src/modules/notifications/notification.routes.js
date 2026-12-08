import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler, send } from '../../utils/http.js';
import { listNotifications, markAllRead } from './notification.service.js';

const router = Router();

router.get('/notifications', requireAuth(), asyncHandler(async (req, res) => send(res, await listNotifications(req.user.id))));
router.post(
  '/notifications/read',
  requireAuth(),
  asyncHandler(async (req, res) => {
    await markAllRead(req.user.id);
    send(res, { ok: true });
  }),
);

export default router;
