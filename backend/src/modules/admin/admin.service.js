import { Category, Expert, Session, User } from '../../models/index.js';
import { assert } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { slugify } from '../../utils/text.js';
import { hashPassword } from '../../lib/security.js';
import { updateSettings } from '../settings/settings.service.js';
import { getExpertDoc, serializeExpert } from '../experts/expert.service.js';
import { expertInput } from '../experts/expert.validation.js';
import { notify } from '../notifications/notification.service.js';
import { serializeAdminUser } from '../users/user.serializer.js';

/** Approve, reject or suspend an expert. Approval requires a complete profile, a service and availability. */
export async function reviewExpert({ id, status, note, commission_bps }) {
  const doc = await getExpertDoc(id, { publicOnly: false });
  assert(doc, 'Expert not found.', 404);
  if (status === 'APPROVED') {
    const expert = serializeExpert(doc);
    expertInput.parse(expert);
    assert(expert.services.length && expert.availability.length, 'Expert needs a session and weekly availability.');
  }
  await Expert.updateOne(
    { _id: id },
    { $set: { status, approvalNote: note, ...(commission_bps === undefined ? {} : { commissionBps: commission_bps }) } },
  );
  await notify([doc.userId._id], {
    type: 'expert.status',
    title: `Profile ${status.toLowerCase()}`,
    body: note || 'Your profile status has been updated.',
  });
}

export const saveSettings = (values) =>
  updateSettings({
    brand: values.brand,
    commissionBps: values.commission_bps,
    feeBps: values.fee_bps,
    taxBps: values.tax_bps,
    rescheduleHours: values.reschedule_hours,
    fullRefundHours: values.full_refund_hours,
    partialRefundHours: values.partial_refund_hours,
    partialRefundPercent: values.partial_refund_percent,
    supportEmail: values.support_email,
  });

export async function saveCategory({ id, name, enabled }) {
  if (id) {
    assert(isId(id), 'Category not found.', 404);
    const result = await Category.updateOne({ _id: id }, { $set: { name, enabled } });
    assert(result.matchedCount, 'Category not found.', 404);
  } else {
    await Category.create({ name, slug: slugify(name), enabled }); // duplicate names surface as 409
  }
}

/** Disable or re-enable an account. Disabling signs the user out everywhere. */
export async function setUserDisabled(admin, { id, disabled }) {
  assert(id !== admin.id, 'You cannot disable your own account.');
  assert(isId(id), 'User not found.', 404);
  const user = await User.findOne({ _id: id, role: { $ne: 'ADMIN' } });
  assert(user, 'Administrator accounts cannot be disabled here.');
  user.disabled = disabled;
  await user.save();
  if (disabled) await Session.deleteMany({ userId: user._id });
}

/** Admin creates a new Host account. */
export async function createHost({ name, phone, contactEmail, email, password }) {
  assert(name?.trim(), 'Full name is required.');
  assert(email?.trim(), 'Host login email is required.');
  assert(password?.length >= 12, 'Password must be at least 12 characters.');

  const exists = await User.findOne({ email: email.toLowerCase().trim() });
  assert(!exists, 'An account with this login email already exists.', 409);

  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    passwordHash: await hashPassword(password),
    role: 'HOST',
    phone: phone?.trim() || '',
    contactEmail: contactEmail?.toLowerCase().trim() || '',
  });
  return serializeAdminUser(user);
}

/** Admin updates a Host account (name, phone, contactEmail, disabled). */
export async function updateHost(adminUser, { id, name, phone, contactEmail, disabled }) {
  assert(isId(id), 'Host not found.', 404);
  const host = await User.findOne({ _id: id, role: 'HOST' });
  assert(host, 'Host not found.', 404);

  if (name !== undefined) host.name = name.trim();
  if (phone !== undefined) host.phone = phone.trim();
  if (contactEmail !== undefined) host.contactEmail = contactEmail.toLowerCase().trim();
  if (disabled !== undefined) {
    host.disabled = disabled;
    if (disabled) await Session.deleteMany({ userId: host._id });
  }
  await host.save();
  return serializeAdminUser(host);
}

/** List all Host accounts for admin panel. */
export async function listHosts() {
  const hosts = await User.find({ role: 'HOST' }).sort({ createdAt: -1 }).lean();
  return hosts.map((h) => ({
    ...serializeAdminUser(h),
    contact_email: h.contactEmail || '',
  }));
}
