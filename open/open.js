/**
 * "Choose a PDF" page (Firefox), shown in a small window (a tab where windows are unavailable).
 * Firefox closes a toolbar popup as soon as it loses focus, which happens when the file dialog opens or a file is dragged in from another
 * window, so choosing/dropping in the popup never completes. A real window does not close.
 * Firefox also refuses to open the file dialog without a click or key press in this very page
 * (one in the popup does not count), so a click anywhere, Enter or Space opens it.
 * The file goes to the viewer through the same IndexedDB hand-off the popup uses.
 */
import { putFile } from '../settings/handoff.js';

const api = globalThis.browser ?? globalThis.chrome;
const drop = document.getElementById('drop');
const input = document.getElementById('file-input');
const text = document.getElementById('drop-text');
// The browser window the popup was opened from; missing when this page runs in a tab.
const fromWindow = Number(new URLSearchParams(location.search).get('win')) || null;

async function showViewer(url) {
  if (!fromWindow) { window.location.replace(url); return; }
  try {
    await api.tabs.create({ url, windowId: fromWindow });
    await api.windows.update(fromWindow, { focused: true });
  } catch (_) {
    await api.windows.create({ url }); // that window was closed meanwhile
  }
  window.close();
}

async function openFile(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
    text.textContent = 'That is not a PDF file';
    return;
  }
  text.textContent = 'Opening…';
  try {
    const key = await putFile(file);
    await showViewer(api.runtime.getURL('viewer/viewer.html') + '?idb=' + key);
  } catch (err) {
    console.error('[Nivra] Could not open file:', err);
    text.textContent = 'Could not open that file';
  }
}

input.addEventListener('change', () => openFile(input.files[0]));
// Clicks need no code: the label fills the window.
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); input.click(); }
});
document.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
document.addEventListener('dragleave', () => drop.classList.remove('is-over'));
document.addEventListener('drop', e => {
  e.preventDefault();
  drop.classList.remove('is-over');
  openFile(e.dataTransfer?.files?.[0]);
});
