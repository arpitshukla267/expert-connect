import { Router } from 'express';
import { z } from 'zod';
import { Category } from '../../models/index.js';
import { requireAuth } from '../../middleware/auth.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { assert } from '../../utils/errors.js';
import {
  getOwnExpert,
  removeService,
  replaceAvailability,
  requireOwnExpert,
  saveService,
  setBlockedDate,
  submitForReview,
  updateProfile,
} from './expert.service.js';
import { availabilityInput, blockedInput, expertInput, serviceInput, serviceRemoveInput } from './expert.validation.js';

const router = Router();
const experts = requireAuth('EXPERT');

router.post(
  '/expert/profile',
  experts,
  body(expertInput),
  asyncHandler(async (req, res) => {
    const expert = await requireOwnExpert(req.user.id);
    const category = await Category.exists({ _id: req.body.category_id, enabled: true });
    await updateProfile(expert.id, req.body, Boolean(category));
    send(res, { ok: true });
  }),
);

router.post(
  '/expert/submit',
  experts,
  asyncHandler(async (req, res) => {
    await submitForReview(req.user.id);
    send(res, { ok: true });
  }),
);

router.post(
  '/expert/services',
  experts,
  body(serviceInput),
  asyncHandler(async (req, res) => {
    await saveService(await requireOwnExpert(req.user.id), req.body);
    send(res, { ok: true });
  }),
);

router.post(
  '/expert/service/remove',
  experts,
  body(serviceRemoveInput),
  asyncHandler(async (req, res) => {
    await removeService(await requireOwnExpert(req.user.id), req.body.id);
    send(res, { ok: true });
  }),
);

router.post(
  '/expert/availability',
  experts,
  body(availabilityInput),
  asyncHandler(async (req, res) => {
    await replaceAvailability(await requireOwnExpert(req.user.id), req.body.ranges);
    send(res, { ok: true });
  }),
);

router.post(
  '/expert/blocked',
  experts,
  body(blockedInput),
  asyncHandler(async (req, res) => {
    await setBlockedDate(await requireOwnExpert(req.user.id), req.body);
    send(res, { ok: true });
  }),
);

router.get(
  '/expert/me',
  experts,
  asyncHandler(async (req, res) => {
    const expert = await getOwnExpert(req.user.id);
    assert(expert, 'Expert profile not found.', 404);
    send(res, expert);
  }),
);

export default router;
