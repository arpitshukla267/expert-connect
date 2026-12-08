import { Expert, Review } from '../../models/index.js';
import { assert } from '../../utils/errors.js';
import { isId, oid } from '../../utils/ids.js';
import { slugify } from '../../utils/text.js';
import { expertInput } from './expert.validation.js';

const MAX_SERVICES = 12;

// ── Reading ────────────────────────────────────────────────────────────────

/** Shape of an expert as the frontend expects it (lib/domain.ts `Expert`). Needs userId and categoryId populated. */
export function serializeExpert(doc) {
  const id = String(doc._id);
  const services = (doc.services ?? [])
    .filter((s) => s.enabled)
    .sort((a, b) => a.duration - b.duration)
    .map((s) => ({ id: String(s._id), expert_id: id, title: s.title, duration: s.duration, price: s.price, enabled: 1 }));
  const availability = [...(doc.availability ?? [])]
    .sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute)
    .map((a) => ({ id: String(a._id), expert_id: id, weekday: a.weekday, start_minute: a.startMinute, end_minute: a.endMinute }));
  return {
    id,
    user_id: String(doc.userId._id),
    slug: doc.slug,
    name: doc.userId.name,
    headline: doc.headline,
    category_id: String(doc.categoryId._id),
    category: doc.categoryId.name,
    bio: doc.bio,
    experience: doc.experience,
    education: doc.education,
    companies: doc.companies,
    certifications: doc.certifications,
    skills: doc.skills ?? [],
    languages: doc.languages ?? [],
    photo: doc.photo,
    portfolio: doc.portfolio,
    timezone: doc.timezone,
    status: doc.status,
    approval_note: doc.approvalNote ?? '',
    commission_bps: doc.commissionBps ?? null,
    rating: doc.ratingAvg ?? 0,
    review_count: doc.ratingCount ?? 0,
    sessions: doc.completedSessions ?? 0,
    price: services.length ? Math.min(...services.map((s) => s.price)) : 0,
    services,
    availability,
  };
}

const withRelations = (query) => query.populate('userId', 'name disabled').populate('categoryId', 'name enabled');
const isPublic = (doc) => doc.status === 'APPROVED' && doc.userId && !doc.userId.disabled && doc.categoryId?.enabled;

/** Lean, populated expert documents. `publicOnly` restricts to approved experts whose account and category are active. */
export async function findExpertDocs(filter = {}, { publicOnly = true } = {}) {
  const docs = await withRelations(Expert.find(publicOnly ? { ...filter, status: 'APPROVED' } : filter))
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  return docs.filter((d) => d.userId && d.categoryId && (!publicOnly || isPublic(d)));
}

export const listExperts = async (opts) => (await findExpertDocs({}, opts)).map(serializeExpert);

export async function getExpertDoc(expertId, { publicOnly = true } = {}) {
  if (!isId(expertId)) return null;
  return (await findExpertDocs({ _id: expertId }, { publicOnly }))[0] ?? null;
}

export async function getExpertBySlug(slug) {
  const doc = (await findExpertDocs({ slug: String(slug) }))[0];
  return doc ? serializeExpert(doc) : null;
}

export async function getExpertById(expertId, { publicOnly = true } = {}) {
  const doc = await getExpertDoc(expertId, { publicOnly });
  return doc ? serializeExpert(doc) : null;
}

/** The signed-in expert's own profile, whatever its approval status. */
export async function getOwnExpert(userId) {
  const doc = (await findExpertDocs({ userId }, { publicOnly: false }))[0];
  return doc ? serializeExpert(doc) : null;
}

export async function requireOwnExpert(userId) {
  const expert = await getOwnExpert(userId);
  assert(expert, 'Expert profile not found.', 404);
  return expert;
}

export function expertSlug(name, userId) {
  return `${slugify(name) || 'expert'}-${String(userId).slice(-8)}`;
}

// ── Writing (expert's own profile) ─────────────────────────────────────────

export async function updateProfile(expertId, v, categoryEnabled) {
  assert(categoryEnabled, 'Choose an active category.');
  const expert = await Expert.findById(expertId);
  assert(expert, 'Expert profile not found.', 404);
  assert(expert.status !== 'SUSPENDED', 'Contact support to reactivate your profile.', 403);
  expert.set({
    headline: v.headline,
    categoryId: oid(v.category_id),
    bio: v.bio,
    experience: v.experience,
    education: v.education,
    companies: v.companies,
    certifications: v.certifications,
    skills: v.skills,
    languages: v.languages,
    photo: v.photo,
    portfolio: v.portfolio,
    timezone: v.timezone,
  });
  // Edits to a live profile go back through review.
  if (expert.status === 'APPROVED') expert.status = 'SUBMITTED';
  await expert.save();
}

export async function submitForReview(userId) {
  const expert = await requireOwnExpert(userId);
  assert(expert.status !== 'SUSPENDED', 'Contact support to reactivate your profile.', 403);
  expertInput.parse(expert); // profile must be complete
  assert(expert.services.length && expert.availability.length, 'Add a session and weekly availability first.');
  if (expert.status === 'APPROVED') return; // already live
  await Expert.updateOne({ _id: expert.id }, { $set: { status: 'SUBMITTED', approvalNote: '' } });
}

export async function saveService(expert, v) {
  if (v.id) {
    const result = await Expert.updateOne(
      { _id: expert.id, 'services._id': v.id },
      { $set: { 'services.$.title': v.title, 'services.$.duration': v.duration, 'services.$.price': v.price } },
    );
    assert(result.matchedCount, 'Service not found.', 404);
    return;
  }
  assert(expert.services.length < MAX_SERVICES, `You can offer up to ${MAX_SERVICES} sessions.`);
  await Expert.updateOne({ _id: expert.id }, { $push: { services: { title: v.title, duration: v.duration, price: v.price } } });
}

export async function removeService(expert, serviceId) {
  await Expert.updateOne({ _id: expert.id, 'services._id': serviceId }, { $set: { 'services.$.enabled': false } });
}

export async function replaceAvailability(expert, ranges) {
  const sorted = [...ranges].sort((a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute);
  const overlaps = sorted.some((r, i) => i > 0 && r.weekday === sorted[i - 1].weekday && r.start_minute < sorted[i - 1].end_minute);
  assert(!overlaps, 'Availability ranges cannot overlap.');
  await Expert.updateOne(
    { _id: expert.id },
    { $set: { availability: sorted.map((r) => ({ weekday: r.weekday, startMinute: r.start_minute, endMinute: r.end_minute })) } },
  );
}

export async function setBlockedDate(expert, { date, reason, remove }) {
  if (remove) {
    await Expert.updateOne({ _id: expert.id }, { $pull: { blockedDates: { date } } });
    return;
  }
  const updated = await Expert.updateOne({ _id: expert.id, 'blockedDates.date': date }, { $set: { 'blockedDates.$.reason': reason } });
  if (!updated.matchedCount) {
    await Expert.updateOne({ _id: expert.id, 'blockedDates.date': { $ne: date } }, { $push: { blockedDates: { date, reason } } });
  }
}

export async function listBlockedDates(expertId) {
  const doc = await Expert.findById(expertId).select('blockedDates').lean();
  return (doc?.blockedDates ?? []).sort((a, b) => a.date.localeCompare(b.date)).map((b) => ({ id: b.date, date: b.date, reason: b.reason }));
}

// ── Stats ──────────────────────────────────────────────────────────────────

/** Re-derive the denormalised rating from visible reviews. Call after a review is added or hidden. */
export async function recomputeExpertStats(expertId) {
  const [row] = await Review.aggregate([
    { $match: { expertId: oid(expertId), hidden: false } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Expert.updateOne({ _id: expertId }, { $set: { ratingAvg: row?.avg ?? 0, ratingCount: row?.count ?? 0 } });
}

export const completedSessionsInc = (expertId) => Expert.updateOne({ _id: expertId }, { $inc: { completedSessions: 1 } });

