/**
 * Nivra Popup Controller
 * ─────────────────────────────────────────────────────────────────────────────
 * Handles:
 *   - Enable/disable toggle via chrome.runtime.sendMessage (direct to SW)
 *   - On disable: if current tab is in Nivra viewer, redirect back to raw PDF
 *   - On enable: if current tab is a raw PDF, redirect into Nivra viewer
 *   - "Open in Nivra" — detects if the active tab has a PDF and redirects it
 *   - "File URL Access" — opens the extension detail page for file access
 *   - Recent files — kept on this device only (settings/recent.js)
 *   Firefox has neither of the last three: web PDFs open in Nivra by themselves once
 *   site access is allowed (the red banner asks for it), and extension pages there
 *   cannot reopen files from the computer, which left the recent list mostly dead ends.
 */

import { putFile } from '../settings/handoff.js';
import { getRecent, removeRecent, clearRecent } from '../settings/recent.js';
import { getReadingPosition } from '../settings/preferences.js';
import { findNewerVersion } from '../settings/update-check.js';

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const toggle       = document.getElementById('toggle-enabled');
const statusCard   = document.getElementById('status-card');
const statusDot    = document.getElementById('status-dot');
const statusLabel  = document.getElementById('status-label');
const statusDetail = document.getElementById('status-detail');

const btnOpenNivra  = document.getElementById('btn-open-in-nivra');
const openDetail    = document.getElementById('open-nivra-detail');

const btnFileAccess = document.getElementById('btn-file-access');

const IS_EDGE = /\bEdg\//.test(navigator.userAgent);
const IS_OPERA = !IS_EDGE && /\bOPR\//.test(navigator.userAgent);
const IS_FIREFOX = /\bFirefox\//.test(navigator.userAgent);
const BROWSER = IS_EDGE ? 'Edge' : IS_OPERA ? 'Opera' : IS_FIREFOX ? 'Firefox' : 'Chrome';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const EXTENSION_ID = chrome.runtime.id;
// Host of the extension's own pages. On Chromium this is the extension id; on Firefox
// it is a per-install UUID (moz-extension://<uuid>/) that differs from runtime.id.
const EXTENSION_HOST = new URL(chrome.runtime.getURL('')).host;
const VIEWER_PATH  = 'viewer/viewer.html';

/**
 * Check if a URL is a Nivra viewer page and extract the original PDF URL.
 * Returns the original PDF URL string, or null if not a Nivra viewer page.
 */
function _extractNivraPdfUrl(tabUrl) {
  if (!tabUrl || !tabUrl.includes(EXTENSION_HOST)) return null;
  try {
    // Same two forms as viewer.js: literal (redirect rule) or percent-encoded
    // (this popup). URLSearchParams would cut a literal URL at its first "&".
    const parsed = new URL(tabUrl);
    const m = /[?&]file=/.exec(parsed.search);
    if (!m) return null;
    let url = parsed.search.slice(m.index + m[0].length);
    if (/^[a-z][a-z0-9+.-]*%3A/i.test(url)) {
      try { url = decodeURIComponent(url); } catch (_) { /* keep as-is */ }
    } else {
      url += parsed.hash;
    }
    return url || null;
  } catch (_) {
    return null;
  }
}

/**
 * Check if a URL points directly to a PDF file (not through Nivra).
 */
function _isRawPdfUrl(url) {
  if (!url) return false;
  if (url.includes(EXTENSION_HOST)) return false;
  return /\.pdf(\?[^#]*)?(#.*)?$/i.test(url);
}

/**
 * Firefox does not let extension pages read file:// URLs, so a local PDF tab stays
 * in Firefox's own viewer; the drop zone is the way to open it in Nivra there.
 */
function _isFirefoxLocalFile(url) {
  return IS_FIREFOX && url.startsWith('file:');
}

// ─── Initialize ───────────────────────────────────────────────────────────────
(async function init() {
  // Ask the service worker for the current state (this also wakes it up)
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_ENABLED' });
    _setToggleUI(response?.enabled !== false);
  } catch (err) {
    console.warn('[Nivra Popup] Could not get state from SW, defaulting to enabled:', err);
    _setToggleUI(true);
  }

  requestAnimationFrame(() => requestAnimationFrame(() => statusCard.classList.add('is-ready')));

  // Check active tab for PDF
  _checkActiveTab();
})();

/** Show the tab's PDF in Nivra, if it is a PDF that Nivra can read. */
function _moveIntoNivra(tab) {
  if (!_isRawPdfUrl(tab.url) || _isFirefoxLocalFile(tab.url)) return;
  chrome.tabs.update(tab.id, { url: chrome.runtime.getURL(VIEWER_PATH) + '?file=' + encodeURIComponent(tab.url) });
  window.close();
}

// ─── Toggle handler ───────────────────────────────────────────────────────────
toggle.addEventListener('change', async () => {
  const enabled = toggle.checked;
  _setToggleUI(enabled);

  try {
    // 1. Tell the service worker to add/remove the redirect rule
    const response = await chrome.runtime.sendMessage({ type: 'SET_ENABLED', enabled });

    if (!response?.success) {
      console.error('[Nivra Popup] SW responded with error:', response?.error);
      return;
    }

    // 2. Handle the CURRENT tab — make the toggle feel immediate
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || !tab.id) return;

    if (!enabled) {
      // Disabled → if the current tab is showing a PDF inside Nivra, send it
      // back to the raw PDF URL so Chrome's default viewer picks it up.
      const originalPdfUrl = _extractNivraPdfUrl(tab.url);
      if (originalPdfUrl) {
        chrome.tabs.update(tab.id, { url: originalPdfUrl });
        window.close();
      }
    } else {
      // Enabled → if the current tab has a raw PDF URL (e.g. user disabled
      // Nivra, opened a PDF in Chrome viewer, then re-enabled), push it
      // through the Nivra viewer.
      _moveIntoNivra(tab);
    }
  } catch (err) {
    console.error('[Nivra Popup] Failed to send toggle message to SW:', err);
  }
});

function _setToggleUI(enabled) {
  toggle.checked = !!enabled;

  if (enabled) {
    statusCard.classList.add('active');
    statusDot.classList.add('on');
    statusLabel.textContent = 'On';
    statusDetail.textContent = 'PDFs open in Nivra';
  } else {
    statusCard.classList.remove('active');
    statusDot.classList.remove('on');
    statusLabel.textContent = 'Off';
    statusDetail.textContent = `PDFs open in ${BROWSER}’s own viewer`;
  }
}

// ─── Open in Nivra ────────────────────────────────────────────────────────────
async function _checkActiveTab() {
  if (IS_FIREFOX) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return;

    const url = tab.url;
    const isAlreadyNivra = !!_extractNivraPdfUrl(url);
    const isRawPdf = _isRawPdfUrl(url);

    if (isRawPdf) {
      btnOpenNivra.disabled = false;
      openDetail.textContent = 'This tab has a PDF';

      btnOpenNivra.addEventListener('click', () => _moveIntoNivra(tab));
    } else if (isAlreadyNivra) {
      openDetail.textContent = 'Already open in Nivra';
    }
  } catch (err) {
    console.warn('[Nivra Popup] Could not check active tab:', err);
  }
}

// ─── Open a PDF from disk (choose or drag-and-drop) ──────────────────────────
const dropZone  = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const dropText  = document.getElementById('drop-zone-text');

async function _openLocalFile(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
    dropText.textContent = 'That is not a PDF file';
    return;
  }
  dropText.textContent = 'Opening…';
  try {
    const key = await putFile(file);
    await chrome.tabs.create({ url: chrome.runtime.getURL(VIEWER_PATH) + '?idb=' + key });
    window.close();
  } catch (err) {
    console.error('[Nivra Popup] Could not open file:', err);
    dropText.textContent = 'Could not open that file';
  }
}

// Firefox closes the popup when the file dialog opens (or a file is dragged in from another
// window), so the choice never arrives. There the zone opens a small window with the same picker.
async function _openPickerWindow() {
  const url = chrome.runtime.getURL('open/open.html');
  const width = 480, height = 380;
  try {
    const win = await chrome.windows.getCurrent();
    await chrome.windows.create({
      url: url + '?win=' + win.id, // the PDF opens as a tab of this window
      type: 'popup', width, height,
      left: Math.round(win.left + (win.width - width) / 2),
      top: Math.round(win.top + (win.height - height) / 2),
      incognito: win.incognito, // private windows have their own IndexedDB
    });
  } catch (_) {
    await chrome.tabs.create({ url }); // e.g. Firefox for Android has no windows API
  }
  window.close();
}

if (IS_FIREFOX) {
  document.getElementById('action-list').hidden = true;
  dropText.textContent = 'Choose a PDF';
  dropZone.querySelector('.drop-zone-secondary').textContent = 'Opens a small window';
  dropZone.setAttribute('aria-label', 'Choose a PDF file in a small window');
  dropZone.addEventListener('click', e => {
    e.preventDefault();
    _openPickerWindow();
  });
  dropZone.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.stopImmediatePropagation(); dropZone.click(); }
  }, true);
}

fileInput.addEventListener('change', () => _openLocalFile(fileInput.files[0]));
dropZone.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
});
['dragenter', 'dragover'].forEach(type => dropZone.addEventListener(type, e => {
  e.preventDefault();
  dropZone.classList.add('is-over');
}));
['dragleave', 'drop'].forEach(type => dropZone.addEventListener(type, e => {
  e.preventDefault();
  dropZone.classList.remove('is-over');
}));
dropZone.addEventListener('drop', e => _openLocalFile(e.dataTransfer?.files?.[0]));
// A drop that misses the zone must not navigate the popup to the file.
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

// ─── File URL Access ──────────────────────────────────────────────────────────
function _openExtensionSettings() {
  chrome.tabs.create({
    url: `${IS_EDGE ? 'edge' : IS_OPERA ? 'opera' : 'chrome'}://extensions/?id=${EXTENSION_ID}`
  });
  window.close();
}

// ─── Firefox: site access instead of file-URL access ─────────────────────────
// Firefox has no "Allow access to file URLs" toggle (the background reports
// file access as unsupported) and treats host_permissions as opt-in, so nothing
// is intercepted until the user grants site access. The banner asks for it; once
// granted it says, still in red, that files on the computer have to be chosen above.
const SITE_ORIGINS = (chrome.runtime.getManifest().host_permissions || [])
  .filter(o => !o.startsWith('file:'));

async function _hasSiteAccess() {
  try { return await chrome.permissions.contains({ origins: SITE_ORIGINS }); }
  catch (_) { return false; }
}

async function _requestSiteAccess() {
  // Must run straight from the click: permissions.request needs a user gesture.
  // Firefox may close the popup while its permission prompt is open.
  let granted = false;
  try { granted = await chrome.permissions.request({ origins: SITE_ORIGINS }); }
  catch (err) { console.warn('[Nivra] Site access request failed:', err); }
  _showFirefoxAccess(granted);
  if (!granted || !toggle.checked) return;
  // A PDF already open in this tab was loaded before Nivra was allowed to see it.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) _moveIntoNivra(tab);
}

function _showFirefoxAccess(granted) {
  const banner = document.getElementById('access-banner');
  const strong = document.createElement('strong');
  if (granted) {
    strong.textContent = 'Local PDFs open in Firefox’s viewer.';
    banner.replaceChildren(strong, ' Firefox does not let add-ons open files from your computer. Click “Choose a PDF” above to read one in Nivra.');
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Allow site access';
    btn.addEventListener('click', _requestSiteAccess);
    strong.textContent = 'Nivra needs permission to open PDFs.';
    banner.replaceChildren(strong, ' Allow access to websites so PDF links open in Nivra.',
      document.createElement('br'), btn);
  }
  banner.hidden = false;
  banner.classList.add('alert');
}

btnFileAccess.addEventListener('click', _openExtensionSettings);
document.getElementById('btn-banner-access').addEventListener('click', _openExtensionSettings);

// Local PDFs only work with "Allow access to file URLs"; say so instead of failing silently.
(async function _checkFileAccess() {
  try {
    const { allowed, unsupported } = await chrome.runtime.sendMessage({ type: 'GET_FILE_ACCESS' });
    if (unsupported) {
      _showFirefoxAccess(await _hasSiteAccess());
      return;
    }
    const banner = document.getElementById('access-banner');
    banner.hidden = !!allowed;
    // Required step: highlight it in red until local-file access is on.
    banner.classList.toggle('alert', !allowed);
    btnFileAccess.classList.toggle('alert', !allowed);
    if (allowed) document.getElementById('file-access-detail').textContent = 'On, local PDFs open in Nivra';
    else document.getElementById('file-access-detail').textContent = 'Off, needed for local PDFs';
  } catch (_) { /* worker unavailable: leave the banner hidden */ }
})();

// ─── Recent files ─────────────────────────────────────────────────────────────
const RECENT_SHOWN = 5;

function _timeAgo(time, now = Date.now()) {
  const min = Math.round((now - time) / 60000);
  if (!time || min < 1) return 'just now';
  if (min < 60) return min + ' min ago';
  const h = Math.round(min / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'yesterday' : d + ' days ago';
  return new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function _whereFrom(url) {
  if (!url) return 'Picked file · choose it again';
  try {
    const u = new URL(url);
    return u.protocol === 'file:' ? 'On this computer' : u.hostname;
  } catch (_) { return ''; }
}

/**
 * If a viewer tab already shows this file (same address or same PDF), bring that tab
 * forward and return true. Viewers that do not have it stay silent; when none answers
 * the message call rejects, which simply means "not open".
 */
async function _switchToOpen(entry) {
  try {
    const found = await chrome.runtime.sendMessage({
      type: 'NIVRA_FIND_OPEN', url: entry.url, fingerprint: entry.fingerprint,
    });
    if (!found?.tabId) return false;
    await chrome.tabs.update(found.tabId, { active: true });
    await chrome.windows.update(found.windowId, { focused: true }).catch(() => {});
    return true;
  } catch (_) {
    return false;
  }
}

async function _renderRecent() {
  const section = document.getElementById('recent-section');
  const list = document.getElementById('recent-list');
  const entries = (await getRecent()).slice(0, RECENT_SHOWN);
  section.hidden = !entries.length;
  const items = await Promise.all(entries.map(async e => {
    const pos = e.fingerprint ? await getReadingPosition(e.fingerprint) : null;
    const li = document.createElement('li');
    li.className = 'recent-item';

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'recent-open';
    open.title = e.url ? e.url : e.name;
    const name = document.createElement('span');
    name.className = 'recent-name';
    name.textContent = e.name;
    const meta = document.createElement('span');
    meta.className = 'recent-meta';
    meta.textContent = [_whereFrom(e.url), pos && pos.page > 1 ? 'page ' + pos.page : '', _timeAgo(e.time)]
      .filter(Boolean).join(' · ');
    open.append(name, meta);
    open.addEventListener('click', async () => {
      if (await _switchToOpen(e)) return window.close();
      if (!e.url) return fileInput.click();   // no address to reopen: choose it again
      await chrome.tabs.create({ url: chrome.runtime.getURL(VIEWER_PATH) + '?file=' + encodeURIComponent(e.url) });
      window.close();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'recent-remove';
    remove.setAttribute('aria-label', 'Remove ' + e.name + ' from recent files');
    remove.title = 'Remove from list';
    remove.textContent = '×';
    remove.addEventListener('click', async () => {
      await removeRecent(e.id);
      _renderRecent();
    });

    li.append(open, remove);
    return li;
  }));
  list.replaceChildren(...items);
}

document.getElementById('btn-clear-recent').addEventListener('click', async () => {
  await clearRecent();
  _renderRecent();
});
if (!IS_FIREFOX) _renderRecent();

// ─── Update available ─────────────────────────────────────────────────────────
// Browsers update extensions late, so tell the user when a newer version is published and
// how to get it now. Silent when offline or up to date.
const STORE_LINKS = {
  Edge: 'https://microsoftedge.microsoft.com/addons/detail/kecobckfpgekkaempmadljlmfplkbalp',
  Firefox: 'https://addons.mozilla.org/en-US/firefox/addon/nivra-dark-mode-pdf-viewer/',
};
const UPDATE_STEPS = {
  Edge: 'Open edge://extensions, switch on Developer mode, then click Update.',
  Chrome: 'Open chrome://extensions, switch on Developer mode, then click Update.',
  Opera: 'Open opera://extensions, switch on Developer mode, then click Update.',
  Firefox: 'Open the menu, choose Add-ons and themes, click the gear icon, then Check for Updates.',
};

(async () => {
  try {
    const current = chrome.runtime.getManifest().version;
    const latest = await findNewerVersion({ current, storage: chrome.storage.local });
    if (!latest) return;
    document.getElementById('update-title').textContent = 'Nivra ' + latest + ' is available';
    document.getElementById('update-text').textContent = 'You have ' + current + '. Your browser has not installed the update yet.';
    document.getElementById('update-steps').textContent = UPDATE_STEPS[BROWSER];
    const link = document.getElementById('update-store-link');
    if (STORE_LINKS[BROWSER]) { link.href = STORE_LINKS[BROWSER]; link.hidden = false; }
    const btn = document.getElementById('btn-update-now');
    // Chromium can ask the browser to check right now; Firefox has no such call.
    if (typeof chrome.runtime.requestUpdateCheck !== 'function') btn.hidden = true;
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Checking…';
      try {
        const res = await chrome.runtime.requestUpdateCheck();
        const status = Array.isArray(res) ? res[0] : res?.status;
        if (status === 'update_available') { btn.textContent = 'Updating…'; setTimeout(() => chrome.runtime.reload(), 1500); }
        else { btn.textContent = 'Not ready yet'; btn.disabled = false; }
      } catch (_) { btn.textContent = 'Try again later'; btn.disabled = false; }
    });
    document.getElementById('update-banner').hidden = false;
  } catch (_) { /* leave the banner hidden */ }
})();
