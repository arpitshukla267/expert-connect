import { Router } from 'express';
import { User } from '../../models/index.js';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { profileInput } from '../auth/auth.validation.js';

const router = Router();

// Any signed-in user (customer, expert or admin) can edit their own contact details.
router.post(
  '/profile',
  requireAuth(),
  body(profileInput),
  asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $set: { name: req.body.name, phone: req.body.phone, city: req.body.city } });
    send(res, { ok: true });
  }),
);

export default router;
