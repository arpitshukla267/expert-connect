import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { asyncHandler, send } from '../../utils/http.js';
import { buildDashboard } from './dashboard.service.js';

const router = Router();
router.get('/dashboard', requireAuth(), asyncHandler(async (req, res) => send(res, await buildDashboard(req.user))));
export default router;
