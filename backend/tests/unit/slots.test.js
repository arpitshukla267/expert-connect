import test from 'node:test';
import assert from 'node:assert/strict';
import { dateInZone, isValidTimeZone, startOfDay, weekdayOf, zonedTime } from '../../src/lib/zoned-time.js';
import { generateSlots, slotCells } from '../../src/lib/slots.js';

const IST = 'Asia/Kolkata';
// 2026-10-05 is a Monday.
const monday = '2026-10-05';
const nowBefore = Date.UTC(2026, 9, 1) / 1000;

test('zonedTime converts IST wall-clock to the right instant', () => {
  assert.equal(zonedTime(monday, 600, IST), Date.UTC(2026, 9, 5, 4, 30) / 1000);
  assert.equal(dateInZone(Date.UTC(2026, 9, 5, 20, 0) / 1000, IST), '2026-10-06'); // 01:30 next day in IST
});

test('zonedTime returns null for a time skipped by daylight saving', () => {
  // US clocks jump from 02:00 to 03:00 on 2026-03-08.
  assert.equal(zonedTime('2026-03-08', 150, 'America/New_York'), null);
  assert.notEqual(zonedTime('2026-03-08', 180, 'America/New_York'), null);
  assert.notEqual(zonedTime('2026-11-01', 90, 'America/New_York'), null); // ambiguous hour still resolves
});

test('weekdayOf and timezone validation', () => {
  assert.equal(weekdayOf(monday), 1);
  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Mars/Olympus'), false);
  assert.ok(startOfDay(monday, IST) < zonedTime(monday, 600, IST));
});

test('generateSlots walks the availability window in 15 minute steps', () => {
  const slots = generateSlots({
    date: monday,
    timezone: IST,
    availability: [{ weekday: 1, startMinute: 600, endMinute: 720 }], // 10:00–12:00
    durationMinutes: 30,
    nowSec: nowBefore,
  });
  assert.equal(slots.length, 7); // 10:00 … 11:30
  assert.equal(slots[0].start, zonedTime(monday, 600, IST));
  assert.equal(slots.at(-1).end, zonedTime(monday, 720, IST));
  assert.match(slots[0].label, /10:00/);
});

test('generateSlots ignores other weekdays, blocked dates and the lead time', () => {
  const base = { date: monday, timezone: IST, durationMinutes: 30, nowSec: nowBefore };
  const tuesdayOnly = [{ weekday: 2, startMinute: 600, endMinute: 720 }];
  assert.equal(generateSlots({ ...base, availability: tuesdayOnly }).length, 0);

  const mondayRange = [{ weekday: 1, startMinute: 600, endMinute: 720 }];
  assert.equal(generateSlots({ ...base, availability: mondayRange, blocked: true }).length, 0);

  const ten = zonedTime(monday, 600, IST);
  // "Now" is 09:50 with a 30 minute lead, so the earliest start is 10:20 — the next point on the 15-minute grid is 10:30.
  const soon = generateSlots({ ...base, availability: mondayRange, nowSec: ten - 600 });
  assert.equal(soon[0].start, ten + 1800);
});

test('generateSlots removes anything that overlaps a busy interval', () => {
  const ten = zonedTime(monday, 600, IST);
  const slots = generateSlots({
    date: monday,
    timezone: IST,
    availability: [{ weekday: 1, startMinute: 600, endMinute: 720 }],
    durationMinutes: 30,
    busy: [{ start: ten + 900, end: ten + 2700 }], // 10:15–10:45
    nowSec: nowBefore,
  });
  const starts = slots.map((s) => s.start - ten);
  // 10:00, 10:15 and 10:30 all overlap the busy 10:15–10:45 block; a session may start exactly when it ends.
  assert.deepEqual(starts, [2700, 3600, 4500, 5400]); // 10:45, 11:00, 11:15, 11:30
});

test('slotCells: touching ranges share no cell, overlapping ranges do', () => {
  const t = 1_800_000_000 - (1_800_000_000 % 900); // on the grid
  const a = slotCells(t, t + 1800);
  const b = slotCells(t + 1800, t + 3600);
  const c = slotCells(t + 900, t + 2700);
  assert.equal(a.length, 2);
  assert.equal(a.filter((x) => b.includes(x)).length, 0);
  assert.ok(a.filter((x) => c.includes(x)).length > 0);
  assert.equal(slotCells(t, t + 3600).length, 4);
});
