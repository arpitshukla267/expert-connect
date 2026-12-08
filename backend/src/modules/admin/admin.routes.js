import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { isCronRequest } from '../../middleware/csrf.js';
import { body } from '../../middleware/validate.js';
import { asyncHandler, send } from '../../utils/http.js';
import { AppError } from '../../utils/errors.js';
import { OBJECT_ID_RE } from '../../utils/ids.js';
import { setReviewHidden } from '../reviews/review.service.js';
import { answerTicket } from '../tickets/ticket.service.js';
import { setWorkshopPublished } from '../workshops/workshop.service.js';
import { retryBlockedJobs } from '../jobs/job.service.js';
import { processDueJobs } from '../jobs/job.runner.js';
import {
  reviewExpert,
  saveCategory,
  saveSettings,
  setUserDisabled,
  createHost,
  updateHost,
  listHosts,
} from './admin.service.js';

const router = Router();
const admin = requireAuth('ADMIN');
const id = z.string().regex(OBJECT_ID_RE, 'Invalid id.');

const settingsInput = z
  .object({
    brand: z.string().trim().min(2).max(40),
    commission_bps: z.number().int().min(0).max(10_000),
    fee_bps: z.number().int().min(0).max(5000),
    tax_bps: z.number().int().min(0).max(5000),
    reschedule_hours: z.number().int().min(0).max(168),
    full_refund_hours: z.number().int().min(0).max(720),
    partial_refund_hours: z.number().int().min(0).max(720),
    partial_refund_percent: z.number().int().min(0).max(100),
    support_email: z.string().email(),
  })
  .refine((s) => s.full_refund_hours >= s.partial_refund_hours, 'Full-refund cutoff must be at least the partial-refund cutoff.');

const ok = (res) => send(res, { ok: true });

router.post(
  '/admin/expert',
  admin,
  body(
    z.object({
      id,
      status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
      note: z.string().max(1000).default(''),
      commission_bps: z.number().int().min(0).max(10_000).nullable().optional(),
    }),
  ),
  asyncHandler(async (req, res) => (await reviewExpert(req.body), ok(res))),
);
router.post('/admin/settings', admin, body(settingsInput), asyncHandler(async (req, res) => (await saveSettings(req.body), ok(res))));
router.post(
  '/admin/category',
  admin,
  body(z.object({ id: id.optional(), name: z.string().trim().min(2).max(60), enabled: z.boolean().default(true) })),
  asyncHandler(async (req, res) => (await saveCategory(req.body), ok(res))),
);
router.post(
  '/admin/user',
  admin,
  body(z.object({ id, disabled: z.boolean() })),
  asyncHandler(async (req, res) => (await setUserDisabled(req.user, req.body), ok(res))),
);
router.post(
  '/admin/review',
  admin,
  body(z.object({ id, hidden: z.boolean() })),
  asyncHandler(async (req, res) => (await setReviewHidden(req.body.id, req.body.hidden), ok(res))),
);
router.post(
  '/admin/ticket',
  admin,
  body(z.object({ id, reply: z.string().min(2).max(3000), status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']) })),
  asyncHandler(async (req, res) => (await answerTicket(req.user, req.body), ok(res))),
);
router.post(
  '/admin/workshop',
  admin,
  body(z.object({ id, published: z.boolean() })),
  asyncHandler(async (req, res) => (await setWorkshopPublished(req.body.id, req.body.published), ok(res))),
);
router.post(
  '/admin/jobs/retry',
  admin,
  asyncHandler(async (_req, res) => {
    await retryBlockedJobs();
    send(res, await processDueJobs());
  }),
);

// Run due jobs now: for an external scheduler (Bearer CRON_SECRET) or a signed-in admin.
router.post(
  '/jobs/run',
  asyncHandler(async (req, res) => {
    if (!isCronRequest(req) && req.user?.role !== 'ADMIN') throw new AppError(req.user ? 403 : 401, 'Administrator access required.');
    send(res, await processDueJobs());
  }),
);

// Host management
router.get('/admin/hosts', admin, asyncHandler(async (_req, res) => send(res, await listHosts())));

router.post(
  '/admin/host/create',
  admin,
  body(
    z.object({
      name: z.string().trim().min(2).max(100),
      phone: z.string().max(30).default(''),
      contactEmail: z.string().email().max(254).or(z.literal('')).default(''),
      email: z.string().email().max(254).transform((s) => s.toLowerCase()),
      password: z.string().min(12).max(128),
    }),
  ),
  asyncHandler(async (req, res) => send(res, await createHost(req.body))),
);

router.post(
  '/admin/host/update',
  admin,
  body(
    z.object({
      id,
      name: z.string().trim().min(2).max(100).optional(),
      phone: z.string().max(30).optional(),
      contactEmail: z.string().email().max(254).or(z.literal('')).optional(),
      disabled: z.boolean().optional(),
    }),
  ),
  asyncHandler(async (req, res) => send(res, await updateHost(req.user, req.body))),
);

// Present in the current UI but outside this release's scope (no favourites, no payout system).
router.post('/favourites', requireAuth(), (_req, _res) => { throw new AppError(501, 'Saved experts are not available yet.'); });
router.post('/admin/payout', admin, (_req, _res) => { throw new AppError(501, 'Payouts are not part of this release.'); });

export default router;
