/**
 * Nivra schedule: switch the look automatically between a "day" and a "night"
 * profile, either at set times or by following the system's light/dark setting.
 *
 * Pure functions; the viewer (viewer.js) supplies the clock and the system theme
 * and applies the profile they pick. Settings live in the prefs (preferences.js):
 *   schedule       'off' | 'time' | 'system'
 *   scheduleDay    profile key for daytime / light system theme   (default reading)
 *   scheduleNight  profile key for night / dark system theme      (default night)
 *   dayStart       minutes after midnight the day profile starts  (default 07:00)
 *   nightStart     minutes after midnight the night profile starts (default 19:00)
 */

/** Which half of the schedule applies: 'day' | 'night', or null when the schedule is off. */
export function scheduleSlot(prefs, { minutes, prefersDark }) {
  if (prefs?.schedule === 'system') return prefersDark ? 'night' : 'day';
  if (prefs?.schedule !== 'time') return null;
  const day = prefs.dayStart, night = prefs.nightStart;
  if (day === night) return 'day';
  // Night runs from nightStart up to dayStart, wrapping past midnight when needed.
  return day < night
    ? (minutes >= night || minutes < day ? 'night' : 'day')
    : (minutes >= night && minutes < day ? 'night' : 'day');
}

/** Profile key the schedule wants now, or null when the schedule is off. */
export function scheduledProfile(prefs, env) {
  const slot = scheduleSlot(prefs, env);
  if (!slot) return null;
  return slot === 'night' ? prefs.scheduleNight : prefs.scheduleDay;
}

/** Minutes after local midnight for a Date. */
export function minutesOf(date) {
  return date.getHours() * 60 + date.getMinutes();
}

/** 420 → "07:00" (the value format of <input type="time">). */
export function minutesToTime(m) {
  const h = Math.floor(m / 60), mm = m % 60;
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

/** "07:00" → 420; null for anything else. */
export function timeToMinutes(text) {
  const m = /^(\d{1,2}):(\d{2})/.exec(text || '');
  if (!m) return null;
  const h = +m[1], mm = +m[2];
  return h < 24 && mm < 60 ? h * 60 + mm : null;
}
