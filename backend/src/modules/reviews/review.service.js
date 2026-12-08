import { Booking, Expert, Review } from '../../models/index.js';
import { AppError, assert, isDuplicateKey } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { toSec } from '../../utils/time.js';
import { recomputeExpertStats } from '../experts/expert.service.js';
import { notify } from '../notifications/notification.service.js';

const serializeReview = (r) => ({
  id: String(r._id),
  rating: r.rating,
  body: r.body,
  name: r.customerId?.name ?? 'Customer',
  created_at: toSec(r.createdAt),
  hidden: r.hidden ? 1 : 0,
});

/** Visible reviews for an expert's public profile, newest first. */
export async function expertReviews(expertId) {
  const rows = await Review.find({ expertId, hidden: false }).sort({ createdAt: -1 }).populate('customerId', 'name').lean();
  return rows.map(serializeReview);
}

/** Every review including hidden ones (admin moderation). */
export async function listAllReviews(limit = 500) {
  const rows = await Review.find().sort({ createdAt: -1 }).limit(limit).populate('customerId', 'name').lean();
  return rows.map(serializeReview);
}

export async function createReview(user, { bookingId, rating, body }) {
  assert(isId(bookingId), 'Booking not found.', 404);
  const booking = await Booking.findById(bookingId).lean();
  assert(booking, 'Booking not found.', 404);
  assert(
    String(booking.customerId) === user.id && booking.status === 'COMPLETED',
    'Only the customer can review a completed session.',
    403,
  );
  try {
    await Review.create({ bookingId: booking._id, customerId: user.id, expertId: booking.expertId, rating, body });
  } catch (err) {
    if (isDuplicateKey(err)) throw new AppError(409, 'You have already reviewed this session.');
    throw err;
  }
  await recomputeExpertStats(booking.expertId);
  const expert = await Expert.findById(booking.expertId).select('userId').lean();
  await notify([expert?.userId], {
    type: 'review.received',
    title: 'New review',
    body: `A customer rated your session ${rating}/5.`,
    bookingId: booking._id,
    dedupeKey: `review:${booking._id}`,
  });
}

export async function setReviewHidden(reviewId, hidden) {
  assert(isId(reviewId), 'Review not found.', 404);
  const review = await Review.findByIdAndUpdate(reviewId, { $set: { hidden } }, { new: true });
  assert(review, 'Review not found.', 404);
  await recomputeExpertStats(review.expertId);
}
