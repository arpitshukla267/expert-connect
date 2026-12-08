import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, assert } from '../utils/errors.js';
import { getSettings } from '../modules/settings/settings.service.js';

let tokenCache = { token: null, until: 0 };

export async function getGoogleCredentials() {
  const settings = await getSettings().catch(() => null);
  const clientId = settings?.googleClientId || env.GOOGLE_CLIENT_ID;
  const clientSecret = settings?.googleClientSecret || env.GOOGLE_CLIENT_SECRET;
  const refreshToken = settings?.googleRefreshToken || env.GOOGLE_REFRESH_TOKEN;
  const calendarId = settings?.googleCalendarId || env.GOOGLE_CALENDAR_ID || 'primary';
  return { clientId, clientSecret, refreshToken, calendarId };
}

export async function isGoogleConnected() {
  const { clientId, clientSecret, refreshToken } = await getGoogleCredentials();
  return Boolean(clientId && clientSecret && refreshToken);
}

async function accessToken() {
  const { clientId, clientSecret, refreshToken } = await getGoogleCredentials();
  assert(
    clientId && clientSecret && refreshToken,
    'Google Calendar is not connected.',
    503,
  );
  if (tokenCache.token && tokenCache.until > Date.now() + 30_000) return tokenCache.token;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.access_token) {
    logger.error({ status: response.status, error: json?.error }, 'Google token refresh failed');
    throw new AppError(502, 'Google authorization needs attention.');
  }
  tokenCache = { token: json.access_token, until: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return tokenCache.token;
}

const eventsUrl = async () => {
  const { calendarId } = await getGoogleCredentials();
  return `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId || 'primary')}/events`;
};

const meetLinkOf = (event) =>
  event.hangoutLink || event.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri || null;

async function google(url, init) {
  const token = await accessToken();
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  return response;
}

/**
 * Create the calendar event with a Google Meet room, or move an existing event to a new time.
 * `eventId` is derived from the booking id so a retried job can never create a second meeting.
 * Returns the Meet link (null if Google has not finished provisioning it yet).
 */
export async function upsertMeetEvent({ eventId, hasMeeting, bookingId, startAt, endAt, summary, description, attendees }) {
  const timing = {
    start: { dateTime: new Date(startAt * 1000).toISOString() },
    end: { dateTime: new Date(endAt * 1000).toISOString() },
  };
  const people = attendees.map((email) => ({ email }));
  const baseUrl = await eventsUrl();

  let response;
  if (hasMeeting) {
    // Rescheduling: keep the same Meet room, only change the time. Attendees get an updated invite.
    response = await google(`${baseUrl}/${eventId}?sendUpdates=all`, {
      method: 'PATCH',
      body: JSON.stringify({ ...timing, summary, description, attendees: people }),
    });
  } else {
    response = await google(`${baseUrl}?conferenceDataVersion=1&sendUpdates=all`, {
      method: 'POST',
      body: JSON.stringify({
        id: eventId,
        ...timing,
        summary,
        description,
        attendees: people,
        conferenceData: { createRequest: { requestId: bookingId, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      }),
    });
    // 409 = a previous attempt already created this event; fetch it instead of failing.
    if (response.status === 409) response = await google(`${baseUrl}/${eventId}`, { method: 'GET' });
  }
  if (!response.ok) {
    logger.error({ status: response.status, body: await response.text().catch(() => '') }, 'Google Calendar request failed');
    throw new AppError(502, 'Google Calendar could not create or update the event.');
  }
  const event = await response.json();
  return { eventId: event.id, link: meetLinkOf(event) };
}

export async function deleteEvent(eventId) {
  const baseUrl = await eventsUrl();
  const response = await google(`${baseUrl}/${eventId}?sendUpdates=all`, { method: 'DELETE' });
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw new AppError(502, 'Could not cancel the calendar event.');
  }
}
