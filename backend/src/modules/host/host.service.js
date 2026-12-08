import { HostAssignment, Booking, User, Settings } from '../../models/index.js';
import { AppError, assert } from '../../utils/errors.js';
import { isId } from '../../utils/ids.js';
import { hydrateBookings } from '../bookings/booking.serializer.js';
import { getSettings, serializeSettings, updateSettings } from '../settings/settings.service.js';
import { serializeUser } from '../users/user.serializer.js';
import { isGoogleConnected } from '../../integrations/google-calendar.js';
import { nowSec, toSec } from '../../utils/time.js';

export async function assignHostToBooking(bookingId) {
  const hosts = await User.find({ role: 'HOST', disabled: false }).lean();
  if (!hosts.length) return null;

  const activeAssignments = await HostAssignment.aggregate([
    { $match: { status: { $in: ['ASSIGNED', 'JOINED'] } } },
    { $group: { _id: '$hostId', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(activeAssignments.map((a) => [String(a._id), a.count]));
  hosts.sort((a, b) => (countMap.get(String(a._id)) || 0) - (countMap.get(String(b._id)) || 0));

  const selectedHost = hosts[0];

  const assignment = await HostAssignment.create({
    bookingId,
    hostId: selectedHost._id,
    status: 'ASSIGNED',
  });

  const updateFields = {
    hostId: selectedHost._id,
    hostAssignedAt: nowSec(),
  };

  // In test mode, provide a mock Google Meet link if not yet populated so Host and participants can test joining
  const booking = await Booking.findById(bookingId).lean();
  if (booking && booking.paymentMode === 'TEST' && !booking.meetLink) {
    updateFields.meetLink = `https://meet.google.com/exp-${String(bookingId).slice(-4)}-test`;
    updateFields.calendarStatus = 'READY';
  }

  await Booking.updateOne({ _id: bookingId }, { $set: updateFields });

  return assignment;
}

export async function getSessionsPool(user) {
  assert(user.role === 'HOST', 'Only hosts can access the sessions pool.', 403);
  const cutoff = nowSec() - 3600;
  const bookings = await Booking.find({
    status: { $in: ['CONFIRMED', 'RESCHEDULED'] },
    endAt: { $gte: cutoff },
  })
    .sort({ startAt: 1 })
    .lean();

  if (!bookings.length) return [];

  const hydrated = await hydrateBookings(bookings, user);

  // Load host names for sessions that have a host assigned
  const hostIds = [...new Set(bookings.map((b) => b.hostId).filter(Boolean).map(String))];
  const hosts = hostIds.length
    ? await User.find({ _id: { $in: hostIds } }).select('name').lean()
    : [];
  const hostMap = new Map(hosts.map((h) => [String(h._id), h.name]));

  const now = nowSec();

  return hydrated.map((b) => {
    const raw = bookings.find((rawB) => String(rawB._id) === b.id);
    const hostIdStr = raw?.hostId ? String(raw?.hostId) : null;
    const isClaimedByMe = Boolean(hostIdStr && hostIdStr === user.id);
    const isClaimed = Boolean(hostIdStr);

    return {
      id: b.id,
      service_title: b.service_title,
      expert_name: b.expert_name,
      customer_name: b.customer_name,
      start_at: b.start_at,
      end_at: b.end_at,
      status: b.status,
      meet_link: b.meet_link,
      host_id: hostIdStr,
      host_name: hostIdStr ? hostMap.get(hostIdStr) || 'Host' : null,
      is_claimed: isClaimed,
      is_claimed_by_me: isClaimedByMe,
      is_in_progress: isClaimed,
      is_live: b.start_at <= now + 900 && b.end_at >= now,
      is_upcoming: b.start_at > now + 900,
    };
  });
}

export async function claimPoolSession(user, bookingId) {
  assert(user.role === 'HOST', 'Only hosts can claim sessions from the pool.', 403);
  assert(isId(String(bookingId)), 'Invalid session id.', 400);

  const booking = await Booking.findById(bookingId);
  assert(booking, 'Session not found.', 404);
  assert(
    ['CONFIRMED', 'RESCHEDULED'].includes(booking.status),
    'This session is not in active status.',
    400,
  );

  // Check if already claimed by another host
  if (booking.hostId && String(booking.hostId) !== user.id) {
    throw new AppError(409, 'This session has already been claimed by another host.');
  }

  const updateFields = {
    hostId: user.id,
    hostAssignedAt: nowSec(),
  };

  if (booking.paymentMode === 'TEST' && !booking.meetLink) {
    updateFields.meetLink = `https://meet.google.com/exp-${String(booking._id).slice(-4)}-test`;
    updateFields.calendarStatus = 'READY';
  }

  await Booking.updateOne({ _id: booking._id }, { $set: updateFields });

  const assignment = await HostAssignment.findOneAndUpdate(
    { bookingId: booking._id, hostId: user.id },
    { $set: { status: 'JOINED', joinedAt: new Date() } },
    { upsert: true, new: true },
  ).lean();

  return {
    ok: true,
    bookingId: String(booking._id),
    meetLink: booking.meetLink || updateFields.meetLink,
    assignmentId: String(assignment._id),
  };
}

export async function buildHostDashboard(user) {
  assert(user.role === 'HOST', 'Only hosts can access this dashboard.', 403);

  const [settings, rawAssignments, googleConnected, hostCount, pool] = await Promise.all([
    getSettings(),
    HostAssignment.find({ hostId: user.id }).sort({ createdAt: -1 }).lean(),
    isGoogleConnected(),
    User.countDocuments({ role: 'HOST', disabled: false }),
    getSessionsPool(user),
  ]);

  const bookingIds = rawAssignments.map((a) => a.bookingId);
  const bookings = bookingIds.length ? await Booking.find({ _id: { $in: bookingIds } }).lean() : [];
  const hydratedBookings = await hydrateBookings(bookings, user);
  const bookingMap = new Map(hydratedBookings.map((b) => [b.id, b]));

  const assignments = rawAssignments.map((a) => {
    const b = bookingMap.get(String(a.bookingId));
    return {
      id: String(a._id),
      booking_id: String(a.bookingId),
      host_id: String(a.hostId),
      status: a.status,
      joined_at: a.joinedAt ? toSec(a.joinedAt) : null,
      left_at: a.leftAt ? toSec(a.leftAt) : null,
      notes: a.notes || '',
      created_at: toSec(a.createdAt),
      booking: b
        ? {
            id: b.id,
            start_at: b.start_at,
            end_at: b.end_at,
            status: b.status,
            service_title: b.service_title,
            expert_name: b.expert_name,
            customer_name: b.customer_name,
            meet_link: b.meet_link,
            calendar_status: b.calendar_status,
          }
        : {
            id: String(a.bookingId),
            start_at: 0,
            end_at: 0,
            status: 'UNKNOWN',
            service_title: 'Session',
            expert_name: '',
            customer_name: '',
            meet_link: null,
            calendar_status: 'NOT_CREATED',
          },
    };
  });

  const stats = {
    total_assigned: assignments.length,
    active: assignments.filter((a) => a.status === 'JOINED' || (a.status === 'ASSIGNED' && a.booking.start_at <= nowSec() && a.booking.end_at >= nowSec())).length,
    completed: assignments.filter((a) => a.status === 'COMPLETED').length,
    pool_available: pool.filter((p) => !p.is_claimed).length,
  };

  let connectedByName = null;
  if (settings.googleConnectedBy) {
    const connUser = await User.findById(settings.googleConnectedBy).select('name').lean();
    connectedByName = connUser?.name || 'Host';
  }

  return {
    user: serializeUser(user),
    settings: serializeSettings(settings),
    assignments,
    pool,
    stats,
    googleIntegration: {
      connected: googleConnected,
      connectedBy: connectedByName,
      isFirstHost: hostCount <= 1,
      calendarId: settings.googleCalendarId || 'primary',
    },
  };
}

export async function updateAssignmentStatus(user, assignmentId, { status, notes }) {
  assert(user.role === 'HOST', 'Only hosts can update assignments.', 403);
  const update = { status };
  if (notes !== undefined) update.notes = notes;
  if (status === 'JOINED') update.joinedAt = new Date();
  if (status === 'COMPLETED' || status === 'CANCELLED') update.leftAt = new Date();

  const assignment = await HostAssignment.findOneAndUpdate(
    { _id: assignmentId, hostId: user.id },
    { $set: update },
    { new: true },
  ).lean();
  assert(assignment, 'Assignment not found.', 404);
  return assignment;
}

export async function setupSharedGoogleIntegration(user, input) {
  assert(user.role === 'HOST', 'Only hosts can configure the shared Google Meet integration.', 403);
  assert(input.clientId?.trim(), 'Google Client ID is required.');
  assert(input.clientSecret?.trim(), 'Google Client Secret is required.');
  assert(input.refreshToken?.trim(), 'Google Refresh Token is required.');

  await updateSettings({
    googleClientId: input.clientId.trim(),
    googleClientSecret: input.clientSecret.trim(),
    googleRefreshToken: input.refreshToken.trim(),
    googleCalendarId: (input.calendarId || 'primary').trim(),
    googleConnectedBy: user.id,
    googleConnectedAt: new Date(),
  });

  return {
    ok: true,
    message: 'Shared Google Meet integration configured successfully across all hosts.',
  };
}

export async function getHostMeetings(hostId) {
  const assignments = await HostAssignment.find({ hostId }).lean();
  const bookingIds = assignments.map((a) => a.bookingId);
  const bookings = await Booking.find({ _id: { $in: bookingIds } }).lean();
  return bookings.map((b) => ({
    id: String(b._id),
    title: b.serviceTitle,
    startAt: b.startAt,
    endAt: b.endAt,
    meetLink: b.meetLink,
    status: b.status,
  }));
}
