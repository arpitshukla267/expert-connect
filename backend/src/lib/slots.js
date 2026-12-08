import { weekdayOf, zonedTime } from './zoned-time.js';

export const SLOT_STEP_MINUTES = 15;
const CELL_SECONDS = SLOT_STEP_MINUTES * 60;

/**
 * Every 15-minute cell a time range occupies, as integers. Two bookings overlap exactly when they share a
 * cell, which lets a unique index on (expertId, cell) enforce "no double booking" atomically in MongoDB.
 */
export function slotCells(startAt, endAt) {
  const first = Math.floor(startAt / CELL_SECONDS);
  const last = Math.ceil(endAt / CELL_SECONDS) - 1;
  const cells = [];
  for (let c = first; c <= last; c++) cells.push(c);
  return cells;
}

/**
 * Bookable start times for one calendar day in the expert's time zone.
 * @param {object} p
 * @param {string} p.date YYYY-MM-DD in the expert's zone
 * @param {string} p.timezone IANA zone of the expert
 * @param {{weekday:number,startMinute:number,endMinute:number}[]} p.availability weekly ranges
 * @param {number} p.durationMinutes
 * @param {boolean} [p.blocked] the expert blocked this date
 * @param {{start:number,end:number}[]} [p.busy] unavailable intervals (unix seconds)
 * @param {number} p.nowSec
 * @param {number} [p.leadSeconds] minimum notice before a session
 */
export function generateSlots({
  date,
  timezone,
  availability,
  durationMinutes,
  blocked = false,
  busy = [],
  nowSec,
  leadSeconds = 1800,
}) {
  if (blocked) return [];
  const weekday = weekdayOf(date);
  const starts = new Set();
  for (const range of availability.filter((a) => a.weekday === weekday)) {
    for (let minute = range.startMinute; minute + durationMinutes <= range.endMinute; minute += SLOT_STEP_MINUTES) {
      const start = zonedTime(date, minute, timezone);
      if (start === null || start < nowSec + leadSeconds) continue;
      const end = start + durationMinutes * 60;
      if (!busy.some((b) => b.start < end && b.end > start)) starts.add(start);
    }
  }
  return [...starts]
    .sort((a, b) => a - b)
    .map((start) => ({
      start,
      end: start + durationMinutes * 60,
      label: new Date(start * 1000).toLocaleTimeString('en-IN', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }),
    }));
}
