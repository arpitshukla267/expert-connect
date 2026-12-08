import { Router } from 'express';
import { asyncHandler, send } from '../../utils/http.js';
import { assert } from '../../utils/errors.js';
import { getSettings, serializeSettings, viewerSeesCommission } from '../settings/settings.service.js';
import { getExpertById, getExpertBySlug, listExperts } from '../experts/expert.service.js';
import { availableSlots } from '../experts/availability.service.js';
import { expertReviews } from '../reviews/review.service.js';
import { listWorkshops } from '../workshops/workshop.service.js';
import { listCategories } from './catalog.service.js';

const router = Router();

// Everything the marketplace home page needs, in one request. Public.
router.get(
  '/catalog',
  asyncHandler(async (req, res) => {
    const [experts, categories, settings, workshops] = await Promise.all([
      listExperts(),
      listCategories(),
      getSettings(),
      listWorkshops(),
    ]);
    send(res, {
      experts,
      categories,
      settings: serializeSettings(settings, { canSeeCommission: viewerSeesCommission(req.user) }),
      workshops,
    });
  }),
);

router.get(
  '/experts/:slug',
  asyncHandler(async (req, res) => {
    let expert = await getExpertBySlug(req.params.slug);
    if (!expert) expert = await getExpertById(req.params.slug);
    assert(expert, 'Expert not found.', 404);
    send(res, { expert, reviews: await expertReviews(expert.id) });
  }),
);

router.get(
  '/slots',
  asyncHandler(async (req, res) => {
    const { expert = '', service = '', date = '', exclude } = req.query;
    send(
      res,
      await availableSlots({
        expertId: String(expert),
        serviceId: String(service),
        date: String(date),
        excludeBookingId: exclude ? String(exclude) : undefined,
      }),
    );
  }),
);

export default router;
