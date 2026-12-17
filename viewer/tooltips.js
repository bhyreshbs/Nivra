/**
 * Quick tooltips for the viewer's toolbar buttons.
 *
 * Reads each button's own `title` ("Print (Ctrl+P)") and shows it in a small
 * glass label beside the button after a short pause, with the shortcut as a key
 * chip. The native tooltip is held back while ours is up: the title is taken
 * off on show and put back on hide, so code that reads or rewrites `title`
 * (the download progress label, the read-aloud state) keeps working. A title
 * changed while the tip is open updates the tip.
 *
 * Shows on mouse hover and on keyboard focus, never for touch. Sits to the left
 * of buttons on the right edge of the window, otherwise above (or below when
 * there is no room), and stays inside the window.
 */

const SHOW_DELAY_MS = 350;
const QUICK_DELAY_MS = 60;     // moving from one button to the next
const QUICK_WINDOW_MS = 600;
const GAP = 10;
const EDGE = 8;

const SCOPE = '#sidebar-toggle, #side-toolbar-shell, #bottom-toolbar, #read-aloud-bar, #present-exit';

let _tip = null;
let _text = null;
let _key = null;
let _target = null;
let _savedTitle = null;
let _timer = 0;
let _hiddenAt = 0;
let _observer = null;
let _mac = false;

function _el() {
  if (_tip) return _tip;
  _tip = document.createElement('div');
  _tip.id = 'nv-tip';
  _tip.setAttribute('role', 'tooltip');
  _tip.hidden = true;
  _text = document.createElement('span');
  _key = document.createElement('kbd');
  _tip.append(_text, _key);
  document.body.appendChild(_tip);
  return _tip;
}

/** "Print (Ctrl+P)" → { label: 'Print', key: 'Ctrl+P' }. Exported for tests. */
export function splitTip(title, mac = false) {
  const m = /^(.*\S)\s*\(([^()]{1,16})\)$/.exec(String(title || '').trim());
  if (!m) return { label: String(title || '').trim(), key: '' };
  let key = m[2].trim();
  if (mac) key = key.replace(/Ctrl\s*\+\s*/g, '⌘');
  return { label: m[1], key };
}

function _candidate(node) {
  const btn = node?.closest?.('button, [role="button"]');
  if (!btn || !btn.closest(SCOPE)) return null;
  if (btn === _target) return btn;
  return btn.getAttribute('title') ? btn : null;
}

function _fill() {
  const t = _target?.getAttribute('title');
  if (t) {
    _savedTitle = t;
    _target.removeAttribute('title');
  }
  const { label, key } = splitTip(_savedTitle, _mac);
  _text.textContent = label;
  _key.textContent = key;
  _key.hidden = !key;
}

function _place() {
  if (!_target || !_tip) return;
  const r = _target.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = _tip.offsetWidth, h = _tip.offsetHeight;
  let side, left, top;
  if (r.left + r.width / 2 > vw * 0.75 && r.left - GAP - w >= EDGE) {
    side = 'left';
    left = r.left - GAP - w;
    top = r.top + r.height / 2 - h / 2;
  } else {
    side = r.top - GAP - h >= EDGE ? 'top' : 'bottom';
    left = r.left + r.width / 2 - w / 2;
    top = side === 'top' ? r.top - GAP - h : r.bottom + GAP;
  }
  left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
  top = Math.max(EDGE, Math.min(top, vh - h - EDGE));
  _tip.dataset.side = side;
  _tip.style.left = `${Math.round(left)}px`;
  _tip.style.top = `${Math.round(top)}px`;
}

function _show() {
  if (!_target || !_target.isConnected) return;
  // A button whose popover is open already shows what it does.
  if (_target.getAttribute('aria-expanded') === 'true') return;
  const tip = _el();
  _fill();
  if (!_text.textContent) { _restore(); return; }
  tip.hidden = false;
  tip.classList.remove('is-visible');
  _place();
  requestAnimationFrame(() => tip.classList.add('is-visible'));
  _observer?.disconnect();
  _observer = new MutationObserver(() => {
    if (!_target?.getAttribute('title')) return;   // our own removal
    _fill();
    _place();
  });
  _observer.observe(_target, { attributes: true, attributeFilter: ['title'] });
}

function _restore() {
  if (_target && _savedTitle != null && !_target.getAttribute('title')) {
    _target.setAttribute('title', _savedTitle);
  }
  _savedTitle = null;
}

function _hide() {
  clearTimeout(_timer);
  _observer?.disconnect();
  _observer = null;
  if (_tip && !_tip.hidden) {
    _tip.classList.remove('is-visible');
    _tip.hidden = true;
    _hiddenAt = performance.now();
  }
  _restore();
  _target = null;
}

function _arm(btn) {
  if (btn === _target) return;
  _hide();
  _target = btn;
  const quick = performance.now() - _hiddenAt < QUICK_WINDOW_MS;
  _timer = setTimeout(_show, quick ? QUICK_DELAY_MS : SHOW_DELAY_MS);
}

export function initTooltips({ isMac = false } = {}) {
  _mac = isMac;

  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const btn = _candidate(e.target);
    if (btn) _arm(btn);
    else if (_target && !_target.contains(e.target)) _hide();
  }, true);

  document.addEventListener('pointerout', e => {
    if (_target && (!e.relatedTarget || !_target.contains(e.relatedTarget))) _hide();
  }, true);

  document.addEventListener('focusin', e => {
    const btn = _candidate(e.target);
    if (btn && btn.matches(':focus-visible')) _arm(btn);
  });
  document.addEventListener('focusout', e => { if (e.target === _target) _hide(); });

  // Anything that acts on the button, or moves the page, closes the tip first,
  // so the title is back in place before click handlers read it.
  document.addEventListener('pointerdown', _hide, true);
  document.addEventListener('keydown', e => { if (_target && e.key !== 'Shift') _hide(); }, true);
  window.addEventListener('scroll', _hide, true);
  window.addEventListener('resize', _hide);
  window.addEventListener('blur', _hide);
}
