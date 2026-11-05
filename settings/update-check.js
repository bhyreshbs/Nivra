/**
 * "A newer version is available" check for the popup.
 *
 * Browsers update extensions on their own schedule (often many hours, sometimes days), so
 * the popup compares the installed version with docs/version.json on the Nivra site. That
 * file is only bumped once a release is live on the stores. The request is a plain GET of
 * a static file: no version, id or user data is sent. The answer is cached for 6 hours.
 */
export const VERSION_URL = 'https://bhyreshbs.github.io/Nivra/version.json';
export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const CACHE_KEY = 'nivraLatestVersion';

const SEMVER = /^\d+\.\d+\.\d+$/;

/** 1 if a > b, -1 if a < b, 0 if equal; null if either is not x.y.z. */
export function compareVersions(a, b) {
  if (!SEMVER.test(a) || !SEMVER.test(b)) return null;
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

/**
 * Returns the newer version string if one is available, otherwise null. Never throws:
 * offline, a bad response or blocked storage simply mean "no update shown".
 */
export async function findNewerVersion({ current, storage, fetchFn = fetch, now = Date.now() }) {
  try {
    let cached = null;
    try { cached = (await storage.get(CACHE_KEY))[CACHE_KEY] || null; } catch (_) { /* ignore */ }
    let latest = cached && now - cached.t < CHECK_EVERY_MS ? cached.v : null;
    if (!latest) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 5000);
      try {
        const res = await fetchFn(VERSION_URL, { cache: 'no-store', credentials: 'omit', signal: ctl.signal });
        if (!res.ok) return null;
        latest = String((await res.json()).version || '');
      } finally { clearTimeout(timer); }
      if (!SEMVER.test(latest)) return null;
      try { await storage.set({ [CACHE_KEY]: { t: now, v: latest } }); } catch (_) { /* ignore */ }
    }
    return compareVersions(latest, current) === 1 ? latest : null;
  } catch (_) {
    return null;
  }
}
