/**
 * Recent files, shown in the popup. Kept in chrome.storage.local only: never
 * synced, never sent anywhere. Not recorded in private / incognito windows.
 *
 * An entry is { id, name, url, fingerprint, time }:
 *   url          the PDF's http(s) or file:// address, so it can be opened again;
 *                '' for a file picked or dropped in the popup (the browser gives
 *                no path for those, and the file itself is not kept)
 *   fingerprint  PDF.js's ID of the document, used to show the page it was left on
 */

const RECENT_KEY = 'nivraRecent';
export const MAX_RECENT = 10;
const FINGERPRINT_RE = /^[0-9a-f]{16,64}$/i;

function _isReopenable(url) {
  try {
    const p = new URL(url).protocol;
    return p === 'http:' || p === 'https:' || p === 'file:';
  } catch (_) { return false; }
}

function _clean(e) {
  if (!e || typeof e !== 'object') return null;
  const name = typeof e.name === 'string' ? e.name.trim().slice(0, 200) : '';
  const url = typeof e.url === 'string' && e.url.length <= 4096 && _isReopenable(e.url) ? e.url : '';
  const fingerprint = typeof e.fingerprint === 'string' && FINGERPRINT_RE.test(e.fingerprint)
    ? e.fingerprint : '';
  if (!name && !url) return null;
  const time = typeof e.time === 'number' && Number.isFinite(e.time) ? e.time : 0;
  // A picked file has no address: it is told apart by its document ID, else its name.
  const id = url || 'local:' + (fingerprint || name);
  return { id, name: name || url, url, fingerprint, time };
}

async function _read() {
  try {
    const list = (await chrome.storage.local.get(RECENT_KEY))[RECENT_KEY];
    return Array.isArray(list) ? list.map(_clean).filter(Boolean) : [];
  } catch (_) { return []; }
}

async function _write(list) {
  try { await chrome.storage.local.set({ [RECENT_KEY]: list }); } catch (_) { /* no storage */ }
}

/** Newest first. */
export async function getRecent() {
  return _read();
}

/** Put a file at the top of the list (moving it up if it is already there). */
export async function addRecent(entry) {
  const clean = _clean({ ...entry, time: Date.now() });
  if (!clean) return;
  const list = (await _read()).filter(e => e.id !== clean.id);
  list.unshift(clean);
  await _write(list.slice(0, MAX_RECENT));
}

export async function removeRecent(id) {
  await _write((await _read()).filter(e => e.id !== id));
}

export async function clearRecent() {
  await _write([]);
}
