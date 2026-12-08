import { Ticket, User } from '../../models/index.js';
import { assert } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { toSec } from '../../utils/time.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { notify } from '../notifications/notification.service.js';

const serialize = (t) => ({
  id: String(t._id),
  user_id: String(t.userId._id ?? t.userId),
  name: t.userId.name ?? '',
  subject: t.subject,
  message: t.message,
  status: t.status,
  reply: t.reply,
  created_at: toSec(t.createdAt),
});

/** Customers and experts raise tickets; admins see everyone's. */
export async function listTickets(user, limit = 500) {
  const rows = await Ticket.find(user.role === 'ADMIN' ? {} : { userId: user.id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('userId', 'name')
    .lean();
  return rows.map(serialize);
}

export async function createTicket(user, { subject, message }) {
  await rateLimit(`ticket:${user.id}`, 5, 3600);
  await Ticket.create({ userId: user.id, userRole: user.role, subject, message });
  const admins = await User.find({ role: 'ADMIN', disabled: false }).select('_id').lean();
  await notify(admins.map((a) => a._id), { type: 'ticket.new', title: 'New support ticket', body: subject });
}

export async function answerTicket(admin, { id, reply, status }) {
  assert(isId(id), 'Ticket not found.', 404);
  const ticket = await Ticket.findByIdAndUpdate(id, { $set: { reply, status, repliedBy: admin.id, repliedAt: new Date() } }, { new: true });
  assert(ticket, 'Ticket not found.', 404);
  await notify([ticket.userId], {
    type: 'ticket.reply',
    title: status === 'RESOLVED' ? 'Your ticket was resolved' : 'Reply to your ticket',
    body: reply.slice(0, 300),
  });
}
