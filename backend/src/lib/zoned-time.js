// Time-zone helpers built on Intl only (no date library). All timestamps are unix seconds.
const formatters = new Map();
function formatter(timeZone) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock parts of an instant in a time zone. */
export function localParts(seconds, timeZone) {
  const parts = formatter(timeZone).formatToParts(new Date(seconds * 1000));
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

/**
 * The instant at which the wall clock in `timeZone` reads `date` + `minute` (minutes after midnight).
 * Returns null when that wall-clock time does not exist (the spring-forward gap).
 */
export function zonedTime(date, minute, timeZone) {
  const [y, m, d] = date.split('-').map(Number);
  const wanted = Date.UTC(y, m - 1, d, Math.floor(minute / 60), minute % 60) / 1000;
  let candidate = wanted;
  for (let i = 0; i < 3; i++) {
    const p = localParts(candidate, timeZone);
    candidate += wanted - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 1000;
  }
  const p = localParts(candidate, timeZone);
  const exact =
    p.year === y && p.month === m && p.day === d && p.hour === Math.floor(minute / 60) && p.minute === minute % 60;
  return exact ? candidate : null;
}

/** YYYY-MM-DD of an instant in a time zone. */
export function dateInZone(seconds, timeZone) {
  const p = localParts(seconds, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Instant of local midnight, tolerating zones where midnight itself is skipped by DST. */
export function startOfDay(date, timeZone) {
  const midnight = zonedTime(date, 0, timeZone);
  if (midnight !== null) return midnight;
  const oneAm = zonedTime(date, 60, timeZone);
  return oneAm === null ? null : oneAm - 3600;
}

/** 0 = Sunday … 6 = Saturday for a calendar date (independent of time zone). */
export const weekdayOf = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const isDateString = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
