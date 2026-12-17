import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scheduleSlot, scheduledProfile, minutesToTime, timeToMinutes, minutesOf,
} from '../settings/schedule.js';

const base = { schedule: 'time', scheduleDay: 'reading', scheduleNight: 'night', dayStart: 420, nightStart: 1140 };
const at = (h, m = 0) => ({ minutes: h * 60 + m, prefersDark: false });

test('off schedule picks nothing', () => {
  assert.equal(scheduleSlot({ ...base, schedule: 'off' }, at(23)), null);
  assert.equal(scheduledProfile({ ...base, schedule: 'off' }, at(23)), null);
  assert.equal(scheduledProfile(undefined, at(23)), null);
});

test('by time: night wraps past midnight', () => {
  assert.equal(scheduledProfile(base, at(6, 59)), 'night');
  assert.equal(scheduledProfile(base, at(7)), 'reading');
  assert.equal(scheduledProfile(base, at(12)), 'reading');
  assert.equal(scheduledProfile(base, at(18, 59)), 'reading');
  assert.equal(scheduledProfile(base, at(19)), 'night');
  assert.equal(scheduledProfile(base, at(0)), 'night');
});

test('by time: night inside one day (night starts before day)', () => {
  const p = { ...base, dayStart: 600, nightStart: 120 };   // night 02:00–10:00
  assert.equal(scheduleSlot(p, at(1)), 'day');
  assert.equal(scheduleSlot(p, at(2)), 'night');
  assert.equal(scheduleSlot(p, at(9, 59)), 'night');
  assert.equal(scheduleSlot(p, at(10)), 'day');
});

test('by time: equal start times mean always day', () => {
  assert.equal(scheduleSlot({ ...base, dayStart: 300, nightStart: 300 }, at(3)), 'day');
});

test('follow system: dark theme means night', () => {
  const p = { ...base, schedule: 'system' };
  assert.equal(scheduledProfile(p, { minutes: 720, prefersDark: true }), 'night');
  assert.equal(scheduledProfile(p, { minutes: 0, prefersDark: false }), 'reading');
});

test('time text round-trips', () => {
  assert.equal(minutesToTime(0), '00:00');
  assert.equal(minutesToTime(1139), '18:59');
  assert.equal(timeToMinutes('07:05'), 425);
  assert.equal(timeToMinutes('7:05'), 425);
  assert.equal(timeToMinutes('24:00'), null);
  assert.equal(timeToMinutes('12:60'), null);
  assert.equal(timeToMinutes(''), null);
  assert.equal(minutesOf(new Date(2026, 0, 1, 19, 30)), 1170);
});
