import mongoose from 'mongoose';
import { Workshop, WorkshopBooking } from '../../models/index.js';
import { testModeEnabled } from '../../config/env.js';
import { AppError, assert, isDuplicateKey } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { slugify } from '../../utils/text.js';
import { nowSec } from '../../utils/time.js';
import { notify } from '../notifications/notification.service.js';

export function serializeWorkshop(w) {
  return {
    id: String(w._id),
    slug: w.slug,
    expert_id: String(w.expertId._id),
    expert_name: w.expertId.userId?.name ?? '',
    title: w.title,
    description: w.description,
    start_at: w.startAt,
    duration: w.duration,
    price: w.price,
    capacity: w.capacity,
    published: w.published ? 1 : 0,
    booked: w.booked,
  };
}

const populateExpert = (q) => q.populate({ path: 'expertId', select: 'userId status', populate: { path: 'userId', select: 'name disabled' } });

/**
 * `publicOnly`: published workshops hosted by an approved expert (the marketplace view).
 * Otherwise every workshop that matches `filter` (admin and the owning expert).
 */
export async function listWorkshops({ filter = {}, publicOnly = true } = {}) {
  const rows = await populateExpert(Workshop.find(publicOnly ? { ...filter, published: true } : filter))
    .sort({ startAt: 1 })
    .lean();
  return rows.filter((w) => w.expertId && (!publicOnly || w.expertId.status === 'APPROVED')).map(serializeWorkshop);
}

export async function createWorkshop(expert, v) {
  assert(expert.status === 'APPROVED', 'Your consultant profile must be approved first.', 403);
  assert(v.start_at > nowSec() + 3600, 'Schedule your workshop at least an hour ahead.');
  const _id = new mongoose.Types.ObjectId();
  await Workshop.create({
    _id,
    slug: `${slugify(v.title) || 'workshop'}-${String(_id).slice(-8)}`,
    expertId: expert.id,
    title: v.title,
    description: v.description,
    startAt: v.start_at,
    duration: v.duration,
    price: v.price,
    capacity: v.capacity,
    published: true,
  });
}

export async function bookWorkshop(user, { id }) {
  assert(user.role === 'CUSTOMER', 'Use a customer account to reserve a seat.', 403);
  assert(isId(id), 'Workshop not available.', 404);
  const now = nowSec();
  const [workshop] = await listWorkshops({ filter: { _id: id } });
  assert(workshop && workshop.start_at > now, 'Workshop not available.', 404);
  // Paid seats need an in-product checkout, which is not built yet; free seats and local test checkout work.
  assert(workshop.price === 0 || testModeEnabled(), 'Paid workshop checkout is not enabled yet.', 503);

  // Claim a seat atomically: the increment only succeeds while seats remain, so capacity can never be exceeded.
  const claimed = await Workshop.findOneAndUpdate(
    { _id: id, published: true, startAt: { $gt: now }, $expr: { $lt: ['$booked', '$capacity'] } },
    { $inc: { booked: 1 } },
    { new: true },
  );
  if (!claimed) throw new AppError(409, 'This workshop is fully booked.');

  try {
    await WorkshopBooking.create({
      workshopId: claimed._id,
      customerId: user.id,
      amount: workshop.price,
      mode: workshop.price === 0 ? 'FREE' : 'TEST',
    });
  } catch (err) {
    await Workshop.updateOne({ _id: claimed._id }, { $inc: { booked: -1 } }); // give the seat back
    if (isDuplicateKey(err)) throw new AppError(409, 'You have already reserved a seat in this workshop.');
    throw err;
  }
  await notify([user.id], {
    type: 'workshop.booked',
    title: 'Workshop seat reserved',
    body: `Your seat in "${workshop.title}" is confirmed.`,
    dedupeKey: `workshop:${claimed._id}:${user.id}`,
  });
}

export async function setWorkshopPublished(workshopId, published) {
  assert(isId(workshopId), 'Workshop not found.', 404);
  const result = await Workshop.updateOne({ _id: workshopId }, { $set: { published } });
  assert(result.matchedCount, 'Workshop not found.', 404);
}

/** A customer's reserved seats, in the `passes` shape the dashboard expects. */
export async function listPasses(customerId) {
  const rows = await WorkshopBooking.find({ customerId }).populate('workshopId', 'title startAt').sort({ createdAt: -1 }).lean();
  return rows
    .filter((r) => r.workshopId)
    .map((r) => ({
      id: String(r._id),
      title: r.workshopId.title,
      start_at: r.workshopId.startAt,
      status: r.status,
      amount: r.amount,
      mode: r.mode,
    }));
}

