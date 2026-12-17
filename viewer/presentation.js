/**
 * Presentation mode (key F, or the side toolbar): the document full screen, one
 * page at a time, fitted to the page area. The toolbars and the thumbnails stay,
 * so every control is still at hand; taps, swipes and the wheel turn pages only
 * over the page area.
 *
 * Next page:     → ↓ Page Down Space Enter N, a tap or click on the right two thirds,
 *                a swipe to the left, or the mouse wheel
 * Previous page: ← ↑ Page Up Backspace P, a tap or click on the left third,
 *                a swipe to the right
 * Home / End:    first / last page
 * Esc or F:      leave
 *
 * Nothing is saved while presenting: the scroll mode, two-page view and zoom from
 * before are put back on leaving, unless the reader changed one of them from the
 * toolbar while presenting, which then stays.
 */

const SCROLL_PAGE = 3;   // pdfjsViewer.ScrollMode.PAGE
const SPREAD_NONE = 0;   // pdfjsViewer.SpreadMode.NONE
const CURSOR_IDLE_MS = 2000;
const WHEEL_GAP_MS = 450;

let ctx = null;          // { getViewer, flash, closePanels, onState }
let _on = false;
let _saved = null;
let _wasFullscreen = false;
let _idleTimer = 0;
let _counterTimer = 0;
let _wheelAt = 0;
let _down = null;
let _counter = null;
let _exitBtn = null;
let _fitted = false;     // page-fit was set by us (and not changed since)

export function isPresenting() { return _on; }

export function togglePresentation() {
  if (_on) stopPresentation();
  else startPresentation();
}

function _fit() {
  requestAnimationFrame(() => {
    const v = ctx.getViewer();
    if (_on && v && _fitted) v.currentScaleValue = 'page-fit';
  });
}

export async function startPresentation() {
  const v = ctx.getViewer();
  if (_on || !v?.pagesCount) return;
  _saved = {
    scrollMode: v.scrollMode,
    spreadMode: v.spreadMode,
    scale: v.currentScaleValue,
  };
  const page = v.currentPageNumber;
  _on = true;
  ctx.closePanels?.();
  document.body.classList.add('presenting');
  _buildChrome();

  v.scrollMode = SCROLL_PAGE;
  v.spreadMode = SPREAD_NONE;
  v.currentPageNumber = page;
  _fitted = true;
  _fit();

  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    }
  } catch { /* not allowed here: present inside the window instead */ }

  document.getElementById('viewerContainer')?.focus({ preventScroll: true });
  _showCounter();
  _wake();
  ctx.flash('Presenting · ← → or tap to turn pages · Esc to leave');
  ctx.onState?.();
}

export function stopPresentation() {
  if (!_on) return;
  _on = false;
  clearTimeout(_idleTimer);
  document.body.classList.remove('presenting', 'nv-cursor-idle');
  if (_counter) _counter.classList.remove('is-visible');
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  _wasFullscreen = false;

  const v = ctx.getViewer();
  if (v && _saved) {
    const page = v.currentPageNumber;
    // Put back only what presenting changed; a choice made from the toolbar
    // while presenting stays.
    if (v.scrollMode === SCROLL_PAGE) v.scrollMode = _saved.scrollMode;
    if (v.spreadMode === SPREAD_NONE) v.spreadMode = _saved.spreadMode;
    if (_fitted && v.currentScaleValue === 'page-fit') v.currentScaleValue = _saved.scale;
    v.currentPageNumber = page;
  }
  _saved = null;
  _fitted = false;
  ctx.onState?.();
}

function _go(dir) {
  const v = ctx.getViewer();
  if (!v) return;
  const moved = dir > 0 ? v.nextPage() : v.previousPage();
  if (moved === false && dir > 0 && v.currentPageNumber >= v.pagesCount) _showCounter('End');
  else _showCounter();
}

function _goTo(n) {
  const v = ctx.getViewer();
  if (!v) return;
  v.currentPageNumber = Math.min(v.pagesCount, Math.max(1, n));
  _showCounter();
}

// ── On-screen bits: page counter and a leave button ───────────────────────────
function _buildChrome() {
  if (_counter) return;
  _counter = document.createElement('div');
  _counter.id = 'present-counter';
  _counter.setAttribute('aria-live', 'polite');
  _exitBtn = document.createElement('button');
  _exitBtn.id = 'present-exit';
  _exitBtn.type = 'button';
  _exitBtn.textContent = 'Leave presentation · Esc';
  _exitBtn.addEventListener('click', e => { e.stopPropagation(); stopPresentation(); });
  document.body.append(_counter, _exitBtn);
}

function _showCounter(extra) {
  const v = ctx.getViewer();
  if (!_counter || !v) return;
  _counter.textContent = extra === 'End'
    ? `${v.pagesCount} / ${v.pagesCount} · end`
    : `${v.currentPageNumber} / ${v.pagesCount}`;
  _counter.classList.add('is-visible');
  clearTimeout(_counterTimer);
  _counterTimer = setTimeout(() => _counter.classList.remove('is-visible'), 1400);
}

/** Show the pointer (and the leave button) again; hide both after a short rest. */
function _wake() {
  document.body.classList.remove('nv-cursor-idle');
  clearTimeout(_idleTimer);
  _idleTimer = setTimeout(() => {
    if (_on) document.body.classList.add('nv-cursor-idle');
  }, CURSOR_IDLE_MS);
}

// ── Input ─────────────────────────────────────────────────────────────────────
/** Taps, swipes and the wheel turn pages only on the page area, not on controls. */
function _isControl(el) {
  if (!el?.closest?.('#viewerContainer')) return true;
  return !!el.closest('a, button, input, select, textarea, label, [contenteditable="true"], ' +
    '.annotationLayer section');
}

function _onKey(e) {
  if (!_on || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.tagName === 'SELECT' || t?.isContentEditable) return;
  if ((e.key === ' ' || e.key === 'Enter') && t?.closest?.('button, a')) return;   // press the control
  let handled = true;
  switch (e.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': case 'Enter': case 'n': case 'N':
      _go(1); break;
    case ' ':
      _go(e.shiftKey ? -1 : 1); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': case 'p': case 'P':
      _go(-1); break;
    case 'Home': _goTo(1); break;
    case 'End': _goTo(ctx.getViewer()?.pagesCount || 1); break;
    case 'Escape': case 'f': case 'F':
      stopPresentation(); break;
    default:
      handled = false;
  }
  if (handled) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}

function _onPointerDown(e) {
  if (!_on || e.button !== 0 || _isControl(e.target)) { _down = null; return; }
  _down = { x: e.clientX, y: e.clientY, t: e.timeStamp };
}

function _onPointerUp(e) {
  if (!_on || !_down || e.button !== 0) return;
  const dx = e.clientX - _down.x;
  const dy = e.clientY - _down.y;
  const dt = e.timeStamp - _down.t;
  _down = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    _go(dx < 0 ? 1 : -1);                       // swipe left → next page
  } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 700) {
    _go(e.clientX < window.innerWidth / 3 ? -1 : 1);
  }
}

function _onWheel(e) {
  if (!_on || e.ctrlKey || _isControl(e.target)) return;
  e.preventDefault();
  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(delta) < 4 || e.timeStamp - _wheelAt < WHEEL_GAP_MS) return;
  _wheelAt = e.timeStamp;
  _go(delta > 0 ? 1 : -1);
}

export function initPresentation(context) {
  ctx = context;
  // Capture phase, so these keys mean "turn the page" before any other handler sees them.
  window.addEventListener('keydown', _onKey, true);
  document.addEventListener('pointerdown', _onPointerDown, true);
  document.addEventListener('pointerup', _onPointerUp, true);
  document.addEventListener('wheel', _onWheel, { passive: false, capture: true });
  document.addEventListener('pointermove', () => { if (_on) _wake(); }, { passive: true });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      _wasFullscreen = true;
      _fit();
    } else if (_on && _wasFullscreen) {
      stopPresentation();                     // Esc / F11 / the browser's own exit
    }
  });
  // Refit when the page area changes size: window, full screen, thumbnails shown or hidden.
  const container = document.getElementById('viewerContainer');
  if (container && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => { if (_on) _fit(); }).observe(container);
  } else {
    window.addEventListener('resize', () => { if (_on) _fit(); });
  }
  // A zoom picked while presenting (toolbar, Ctrl +/−) is kept: stop refitting.
  ctx.eventBus?.on('scalechanging', ({ presetValue }) => {
    if (_on && presetValue !== 'page-fit') _fitted = false;
  });
}
