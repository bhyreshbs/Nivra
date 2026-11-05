/**
 * Full-tab "choose a PDF" page (Firefox). Firefox closes a toolbar popup as soon as it loses
 * focus, which happens when the file dialog opens or a file is dragged in from another
 * window, so choosing/dropping in the popup never completes. A normal tab does not close.
 * The file goes to the viewer through the same IndexedDB hand-off the popup uses.
 */
import { putFile } from '../settings/handoff.js';

const api = globalThis.browser ?? globalThis.chrome;
const drop = document.getElementById('drop');
const input = document.getElementById('file-input');
const text = document.getElementById('drop-text');

async function openFile(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
    text.textContent = 'That is not a PDF file';
    return;
  }
  text.textContent = 'Opening…';
  try {
    const key = await putFile(file);
    window.location.replace(api.runtime.getURL('viewer/viewer.html') + '?idb=' + key);
  } catch (err) {
    console.error('[Nivra] Could not open file:', err);
    text.textContent = 'Could not open that file';
  }
}

input.addEventListener('change', () => openFile(input.files[0]));
drop.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
});
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
drop.addEventListener('drop', e => openFile(e.dataTransfer?.files?.[0]));
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); openFile(e.dataTransfer?.files?.[0]); });
