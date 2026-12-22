/**
 * Read aloud (key A, or the side toolbar) with the browser's own speech synthesis
 * (window.speechSynthesis). Only voices the browser reports as local
 * (SpeechSynthesisVoice.localService) are used unless the reader turns on online
 * voices, which send the text to the browser maker's speech service.
 *
 * Reading goes sentence by sentence through paragraphs and pages; the sentence
 * being spoken is marked on the page. Lines and paragraphs come from
 * text-blocks.js, worked out from each page's text content, so they are known even
 * for pages whose text layer is not drawn.
 */

import { pageBlocks, splitSentences } from './text-blocks.js';

const RATES = [0.8, 1, 1.2, 1.4, 1.7, 2];
const NO_TEXT_PAGE_LIMIT = 40;   // pages without text to skip before giving up

let ctx = null;            // { getViewer, getDoc, flash, getPrefs, savePrefs, onState }
let _stage = null;
let _container = null;

// ── Text of pages ─────────────────────────────────────────────────────────────
let _docToken = 0;
const _pending = new Map();   // page number → Promise<blocks>
const _ready = new Map();     // page number → blocks

function _blocksFor(n) {
  if (_ready.has(n)) return Promise.resolve(_ready.get(n));
  let p = _pending.get(n);
  if (!p) {
    const doc = ctx.getDoc();
    const token = _docToken;
    if (!doc || n < 1 || n > doc.numPages) return Promise.resolve({ lines: [], paragraphs: [] });
    p = doc.getPage(n)
      .then(page => page.getTextContent())
      .then(tc => pageBlocks(tc))
      .catch(() => ({ lines: [], paragraphs: [] }))
      .then(b => {
        if (token === _docToken) _ready.set(n, b);
        _pending.delete(n);
        return b;
      });
    _pending.set(n, p);
  }
  return p;
}

// ── Geometry: PDF boxes ↔ the screen ──────────────────────────────────────────
function _pageGeom(n) {
  const pv = ctx.getViewer()?.getPageView(n - 1);
  if (!pv?.div || !pv.viewport) return null;
  const rect = pv.div.getBoundingClientRect();
  if (!rect.width) return null;
  return {
    vp: pv.viewport,
    rect,
    left: rect.left + pv.div.clientLeft,
    top: rect.top + pv.div.clientTop,
  };
}

/** Screen (client) rectangle of a PDF-space box on a page. */
function _toClient(geom, box) {
  const [ax, ay] = geom.vp.convertToViewportPoint(box.x1, box.y1);
  const [bx, by] = geom.vp.convertToViewportPoint(box.x2, box.y2);
  return {
    left: geom.left + Math.min(ax, bx),
    right: geom.left + Math.max(ax, bx),
    top: geom.top + Math.min(ay, by),
    bottom: geom.top + Math.max(ay, by),
  };
}

function _pageAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest?.('.page[data-page-number]');
  return el && _container.contains(el) ? +el.dataset.pageNumber : 0;
}

/** Index of the line of `blocks` nearest a screen point, or -1 if none is close. */
function _lineAt(blocks, geom, x, y, loose = false) {
  if (!blocks?.lines.length) return -1;
  const [px, py] = geom.vp.convertToPdfPoint(x - geom.left, y - geom.top);
  let best = -1;
  let bestScore = Infinity;
  blocks.lines.forEach((line, i) => {
    const dy = py < line.y1 ? line.y1 - py : py > line.y2 ? py - line.y2 : 0;
    const dx = px < line.x1 ? line.x1 - px : px > line.x2 ? px - line.x2 : 0;
    if (!loose && dy > line.h * 1.2) return;
    const score = dy * 4 + dx;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

// ── State ─────────────────────────────────────────────────────────────────────
let _reading = null;      // { page, para, sentences, si, playing }

// ── Overlay: the sentence being read ──────────────────────────────────────────
let _layer = null;
let _speechMarks = [];
let _frame = 0;
let _instant = true;      // next draw jumps (zoom, resize) instead of gliding

/*
 * The marks live inside the scrolling container, in content coordinates, so they
 * scroll with the pages and never trail behind the text.
 */
function _ensureLayer() {
  if (!_layer) {
    _layer = document.createElement('div');
    _layer.className = 'nv-read-layer';
    _layer.setAttribute('aria-hidden', 'true');
  }
  if (_layer.parentNode !== _container) _container.appendChild(_layer);
}

/** Client coordinates of the container's content origin (scroll included). */
function _origin() {
  const c = _container.getBoundingClientRect();
  return {
    left: c.left + _container.clientLeft - _container.scrollLeft,
    top: c.top + _container.clientTop - _container.scrollTop,
  };
}

function _place(el, r, o) {
  el.hidden = !r;
  if (!r) return;
  el.style.left = `${r.left - o.left}px`;
  el.style.top = `${r.top - o.top}px`;
  el.style.width = `${r.right - r.left}px`;
  el.style.height = `${r.bottom - r.top}px`;
}

const _pad = (r, x, y = x) =>
  r && { left: r.left - x, right: r.right + x, top: r.top - y, bottom: r.bottom + y };

/** Redraw on the next frame (cheap to call often). `instant` skips the glide. */
export function refreshReadingTools(instant = false) {
  if (instant === true) _instant = true;
  if (_frame) return;
  _frame = requestAnimationFrame(() => { _frame = 0; _draw(); });
}

function _draw() {
  if (!_stage) return;
  if (!_reading) {
    if (_layer) _layer.hidden = true;
    return;
  }
  _ensureLayer();
  _layer.hidden = false;
  _layer.classList.toggle('is-instant', _instant);
  _instant = false;
  const origin = _origin();

  // The sentence being read
  const rects = _sentenceRects();
  while (_speechMarks.length < rects.length) {
    const m = document.createElement('div');
    m.className = 'nv-speech-mark';
    _layer.appendChild(m);
    _speechMarks.push(m);
  }
  _speechMarks.forEach((m, i) => _place(m, rects[i] ? _pad(rects[i], 2, 2) : null, origin));
}

/** Screen rectangles of the parts of lines the current sentence covers. */
function _sentenceRects() {
  const r = _reading;
  const blocks = _ready.get(r.page);
  const geom = blocks && _pageGeom(r.page);
  const para = blocks?.paragraphs[r.para];
  const s = r.sentences[r.si];
  if (!geom || !para || !s) return [];
  const out = [];
  para.ranges.forEach(([a, b], i) => {
    if (!(a < s.end && b > s.start) || b <= a) return;
    const line = para.lines[i];
    const from = Math.max(0, (Math.max(a, s.start) - a) / (b - a));
    const to = Math.min(1, (Math.min(b, s.end) - a) / (b - a));
    const w = line.x2 - line.x1;
    out.push(_toClient(geom, { ...line, x1: line.x1 + w * from, x2: line.x1 + w * to }));
  });
  return out;
}

// ── Choosing a line ───────────────────────────────────────────────────────────
/** Pages whose boxes are (at least partly) in view, top to bottom. */
function _visiblePages() {
  const v = ctx.getViewer();
  const s = _container.getBoundingClientRect();
  const out = [];
  if (!v?.pagesCount) return out;
  const cur = v.currentPageNumber || 1;
  for (let n = Math.max(1, cur - 2); n <= Math.min(v.pagesCount, cur + 3); n++) {
    const g = _pageGeom(n);
    if (g && g.rect.bottom > s.top && g.rect.top < s.bottom &&
        g.rect.right > s.left && g.rect.left < s.right) out.push(n);
  }
  return out;
}

/**
 * The line nearest a height in the view (a fraction from the top). With
 * `below`, the first line at or below that height is preferred.
 */
async function _lineNear(frac, below = false) {
  const s = _container.getBoundingClientRect();
  const y = s.top + s.height * frac;
  let best = null;
  for (const n of _visiblePages()) {
    const blocks = await _blocksFor(n);
    const geom = _pageGeom(n);
    if (!geom) continue;
    blocks.lines.forEach((line, i) => {
      const r = _toClient(geom, line);
      if (r.bottom < s.top || r.top > s.bottom) return;
      const d = below
        ? (r.bottom >= y ? r.top - y : 1e6 + (y - r.bottom))
        : Math.abs((r.top + r.bottom) / 2 - y);
      if (!best || Math.abs(d) < Math.abs(best.d)) best = { page: n, line: i, d };
    });
  }
  return best && { page: best.page, line: best.line };
}

async function _lineAtPoint(x, y, loose = false) {
  const n = _pageAt(x, y);
  if (!n) return null;
  const blocks = await _blocksFor(n);
  const geom = _pageGeom(n);
  const i = geom ? _lineAt(blocks, geom, x, y, loose) : -1;
  return i >= 0 ? { page: n, line: i } : null;
}

/** Scroll so a screen rectangle sits comfortably in view. */
function _reveal(r, smooth) {
  if (!r) return;
  const s = _container.getBoundingClientRect();
  if (r.top >= s.top + s.height * 0.1 && r.bottom <= s.top + s.height * 0.82) return;
  const top = _container.scrollTop + (r.top - (s.top + s.height * 0.3));
  _container.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
}

// ── Read aloud ────────────────────────────────────────────────────────────────
const _synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let _gen = 0;           // bumps on every start / stop, so late events of old utterances are ignored
let _utterance = null;  // keep a reference: Chrome drops events of collected utterances
let _navSeq = 0;
let _bar = null;
let _barEls = {};

export function canReadAloud() {
  return !!_synth && typeof window.SpeechSynthesisUtterance === 'function';
}
export function isReadingAloud() { return !!_reading; }

function _allVoices() {
  try { return _synth.getVoices() || []; } catch { return []; }
}
function _localVoices() { return _allVoices().filter(v => v.localService); }
function _onlineVoices() { return _allVoices().filter(v => !v.localService); }
function _usableVoices() {
  return ctx.getPrefs().speechOnline ? _allVoices() : _localVoices();
}

let _metaLang = '';        // the document's own language (its /Lang), when it has one

function _docLang() {
  return String(_metaLang || navigator.language || 'en').toLowerCase().replace('_', '-');
}

function _pickVoice() {
  const voices = _usableVoices();
  if (!voices.length) return null;
  const want = ctx.getPrefs().speechVoice;
  const chosen = want && voices.find(v => v.voiceURI === want);
  if (chosen) return chosen;
  const lang = _docLang();
  const base = lang.split('-')[0];
  const sameLang = v => v.lang?.toLowerCase().replace('_', '-');
  return voices.find(v => sameLang(v) === lang && v.default) ||
         voices.find(v => sameLang(v) === lang) ||
         voices.find(v => sameLang(v)?.split('-')[0] === base && v.default) ||
         voices.find(v => sameLang(v)?.split('-')[0] === base) ||
         voices.find(v => v.default) || voices[0];
}

/** Voices load late in Chromium: wait for them (briefly) on first use. */
function _voicesReady() {
  if (_allVoices().length) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { _synth.removeEventListener?.('voiceschanged', done); resolve(); };
    _synth.addEventListener?.('voiceschanged', done);
    setTimeout(done, 1500);
  });
}

function _rate() {
  const r = +ctx.getPrefs().speechRate;
  return Number.isFinite(r) && r >= 0.5 && r <= 2 ? r : 1;
}

/** Where reading starts: the selection, else the top of the view. */
async function _startPosition() {
  const sel = window.getSelection?.();
  if (sel && sel.rangeCount && !sel.isCollapsed) {
    const range = sel.getRangeAt(0);
    const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    if (node && _container.contains(node)) {
      const r = range.getClientRects()[0];
      const pos = r && await _lineAtPoint(r.left + 1, (r.top + r.bottom) / 2, true);
      if (pos) return pos;
    }
  }
  return _lineNear(0.06, true);
}

/** Reading position (paragraph + sentence) of a line. */
function _readPos(pos) {
  const blocks = _ready.get(pos.page);
  const line = blocks?.lines[pos.line];
  if (!line) return null;
  const para = blocks.paragraphs[line.para];
  const sentences = splitSentences(para.text);
  const start = para.ranges[line.index]?.[0] ?? 0;
  let si = sentences.findIndex(s => s.end > start);
  if (si < 0) si = 0;
  return { page: pos.page, para: line.para, sentences, si };
}

export async function startReadAloud(from = null) {
  if (!canReadAloud()) { ctx.flash('Read aloud is not available in this browser'); return; }
  const doc = ctx.getDoc();
  if (!doc) return;
  if (_metaLang === '') {
    const meta = await doc.getMetadata?.().catch(() => null);
    _metaLang = typeof meta?.info?.Language === 'string' ? meta.info.Language.trim() : null;
  }
  await _voicesReady();
  const pos = from || await _startPosition();
  if (!pos) { ctx.flash('No text to read on this page'); return; }
  const rp = _readPos(pos);
  if (!rp?.sentences.length) { ctx.flash('No text to read here'); return; }
  _reading = { ...rp, playing: true };
  _showBar();
  _speakCurrent();
  ctx.onState?.();
}

export function stopReadAloud() {
  if (!_reading) return false;
  _gen++;
  _navSeq++;
  try { _synth.cancel(); } catch { /* nothing to stop */ }
  _reading = null;
  _utterance = null;
  _hideBar();
  ctx.onState?.();
  refreshReadingTools();
  return true;
}

export function pauseReadAloud() {
  if (!_reading?.playing) return;
  _reading.playing = false;
  _gen++;
  try { _synth.cancel(); } catch { /* nothing to stop */ }
  _updateBar();
}

export function resumeReadAloud() {
  if (!_reading || _reading.playing) return;
  _reading.playing = true;
  _speakCurrent();
}

/** A: start reading, or pause / resume. */
export function toggleReadAloud() {
  if (!_reading) startReadAloud();
  else if (_reading.playing) pauseReadAloud();
  else resumeReadAloud();
}

function _followSentence(smooth) {
  const r = _reading;
  const blocks = _ready.get(r.page);
  const para = blocks?.paragraphs[r.para];
  const s = r.sentences[r.si];
  if (!para || !s) return;
  const v = ctx.getViewer();
  if (v && v.scrollMode === 3 && v.currentPageNumber !== r.page) v.currentPageNumber = r.page;
  const rects = _sentenceRects();
  if (rects.length) {
    _reveal({
      left: Math.min(...rects.map(x => x.left)), right: Math.max(...rects.map(x => x.right)),
      top: Math.min(...rects.map(x => x.top)), bottom: Math.max(...rects.map(x => x.bottom)),
    }, smooth);
  }
  refreshReadingTools();
}

function _speakCurrent() {
  const r = _reading;
  if (!r) return;
  const s = r.sentences[r.si];
  _followSentence(true);
  _updateBar();
  if (!r.playing || !s) return;

  const voice = _pickVoice();
  if (!voice) {
    r.playing = false;
    _updateBar();
    ctx.flash(_onlineVoices().length
      ? 'No voices on this device · choose "More voices (online)" in the read-aloud bar'
      : 'No speech voices are installed on this device');
    return;
  }

  const my = ++_gen;
  try { if (_synth.speaking || _synth.pending) _synth.cancel(); } catch { /* ignore */ }
  const u = new SpeechSynthesisUtterance(s.text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = _rate();
  u.onend = () => {
    if (my === _gen && _reading === r && r.playing) _move(1, true);
  };
  u.onerror = e => {
    if (my !== _gen || e.error === 'interrupted' || e.error === 'canceled') return;
    pauseReadAloud();
    ctx.flash(`Read aloud stopped (${e.error || 'speech error'})`);
  };
  _utterance = u;
  // Chromium can drop a speak() that comes straight after cancel(): leave it a tick.
  setTimeout(() => {
    if (my !== _gen) return;
    try { if (_synth.paused) _synth.resume(); } catch { /* ignore */ }
    _synth.speak(u);
  }, 30);
}

/** Next / previous sentence, across paragraphs and pages. */
async function _move(dir, auto = false) {
  const r = _reading;
  if (!r) return;
  if (r.si + dir >= 0 && r.si + dir < r.sentences.length) {
    r.si += dir;
    _speakCurrent();
    return;
  }
  const seq = ++_navSeq;
  _gen++;    // nothing may move us while the next page's text loads
  const doc = ctx.getDoc();
  let page = r.page;
  let pi = r.para + dir;
  let blocks = await _blocksFor(page);
  let skipped = 0;
  for (;;) {
    if (seq !== _navSeq || _reading !== r) return;
    while (pi >= 0 && pi < blocks.paragraphs.length) {
      const sentences = splitSentences(blocks.paragraphs[pi].text);
      if (sentences.length) {
        Object.assign(r, { page, para: pi, sentences, si: dir > 0 ? 0 : sentences.length - 1 });
        _speakCurrent();
        return;
      }
      pi += dir;
    }
    page += dir;
    if (!doc || page < 1 || page > doc.numPages) {
      if (dir > 0) {
        stopReadAloud();
        ctx.flash('End of document');
      } else {
        r.si = 0;
        _speakCurrent();
      }
      return;
    }
    blocks = await _blocksFor(page);
    if (!blocks.paragraphs.length && ++skipped > NO_TEXT_PAGE_LIMIT) {
      if (_reading === r) {
        stopReadAloud();
        ctx.flash('No more text to read (the pages may be scanned images)');
      }
      return;
    }
    pi = dir > 0 ? 0 : blocks.paragraphs.length - 1;
  }
}

// ── Read-aloud bar ────────────────────────────────────────────────────────────
const SVG_NS = 'http://www.w3.org/2000/svg';
function _icon(paths, size = 16) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d.replace('!', ''));
    if (d[0] === '!') { p.setAttribute('fill', 'currentColor'); p.setAttribute('stroke', 'none'); }
    svg.appendChild(p);
  }
  return svg;
}
// Drawn on the 16px grid so lines stay sharp; "!" marks a filled shape.
const ICONS = {
  prev:  ['!M12.5 2.5v11L5 8z', 'M3.5 2.5v11'],
  next:  ['!M3.5 2.5v11L11 8z', 'M12.5 2.5v11'],
  play:  ['!M4 2v12l9-6z'],
  pause: ['!M4 2h3v12H4zM9 2h3v12H9z'],
  close: ['m3 3 10 10M13 3 3 13'],
};

function _button(id, label, icon, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ra-btn';
  b.id = id;
  b.title = label;
  b.setAttribute('aria-label', label);
  if (icon) b.appendChild(_icon(ICONS[icon]));
  b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
  return b;
}

function _buildBar() {
  if (_bar) return;
  _bar = document.createElement('div');
  _bar.id = 'read-aloud-bar';
  _bar.setAttribute('role', 'toolbar');
  _bar.setAttribute('aria-label', 'Read aloud');
  _bar.hidden = true;

  const prev = _button('ra-prev', 'Previous sentence', 'prev', () => _move(-1));
  const play = _button('ra-play', 'Pause (A)', 'pause', () => toggleReadAloud());
  const next = _button('ra-next', 'Next sentence', 'next', () => _move(1));
  const rate = _button('ra-rate', 'Reading speed', null, () => {
    const cur = _rate();
    const i = RATES.findIndex(x => x >= cur - 0.01);
    const nextRate = RATES[(i + 1) % RATES.length];
    ctx.savePrefs({ speechRate: nextRate });
    _updateBar();
    if (_reading?.playing) _speakCurrent();
  });
  rate.classList.add('ra-rate');

  const voice = document.createElement('select');
  voice.id = 'ra-voice';
  voice.className = 'nv-select ra-voice';
  voice.title = 'Voice';
  voice.setAttribute('aria-label', 'Voice');
  voice.addEventListener('change', _onVoiceChange);
  voice.addEventListener('keydown', e => e.stopPropagation());

  const sep = document.createElement('span');
  sep.className = 'ra-sep';
  const close = _button('ra-close', 'Stop reading (Esc)', 'close', () => stopReadAloud());

  _bar.append(prev, play, next, sep, rate, voice, close);
  document.body.appendChild(_bar);
  _barEls = { play, rate, voice };
  _synth?.addEventListener?.('voiceschanged', _fillVoices);
}

function _voiceLabel(v) { return `${v.name.replace(/^Microsoft |^Google /, '')} · ${v.lang}`; }

function _fillVoices() {
  const sel = _barEls.voice;
  if (!sel) return;
  const online = !!ctx.getPrefs().speechOnline;
  const local = _localVoices();
  const remote = _onlineVoices();
  const current = _pickVoice();
  const lang = _docLang().split('-')[0];
  const ofLang = v => (String(v.lang || '').toLowerCase().startsWith(lang) ? 1 : 0);
  const byLang = (a, b) => (ofLang(b) - ofLang(a)) || a.name.localeCompare(b.name);
  sel.replaceChildren();

  const add = (parent, value, text, voice) => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    if (voice && current && voice.voiceURI === current.voiceURI) o.selected = true;
    parent.appendChild(o);
  };

  if (!local.length && !(online && remote.length)) {
    add(sel, '', 'No voices on this device');
  }
  const localGroup = document.createElement('optgroup');
  localGroup.label = 'On this device';
  local.sort(byLang).forEach(v => add(localGroup, v.voiceURI, _voiceLabel(v), v));
  if (local.length) sel.appendChild(localGroup);

  if (remote.length) {
    if (online) {
      const g = document.createElement('optgroup');
      g.label = 'Online · text is sent to the voice service';
      remote.sort(byLang).forEach(v => add(g, v.voiceURI, _voiceLabel(v), v));
      sel.appendChild(g);
      add(sel, '__local', 'Use device voices only');
    } else {
      add(sel, '__online', 'More voices (online)…');
    }
  }
}

function _onVoiceChange(e) {
  const value = e.target.value;
  if (value === '__online') {
    const ok = window.confirm(
      'Online voices send the text being read to your browser maker\'s speech service ' +
      '(for example Google or Microsoft). Nivra itself sends nothing.\n\nUse online voices?');
    if (ok) ctx.savePrefs({ speechOnline: true });
    _fillVoices();
  } else if (value === '__local') {
    const v = _allVoices().find(x => x.voiceURI === ctx.getPrefs().speechVoice);
    ctx.savePrefs({ speechOnline: false, ...(v && !v.localService ? { speechVoice: '' } : {}) });
    _fillVoices();
  } else if (value) {
    ctx.savePrefs({ speechVoice: value });
  } else return;
  if (_reading?.playing) _speakCurrent();
}

function _showBar() {
  _buildBar();
  _fillVoices();
  _bar.hidden = false;
  requestAnimationFrame(() => _bar.classList.add('is-visible'));
  _updateBar();
}

function _hideBar() {
  if (!_bar) return;
  _bar.classList.remove('is-visible');
  _bar.hidden = true;
}

function _updateBar() {
  if (!_bar) return;
  const playing = !!_reading?.playing;
  const { play, rate } = _barEls;
  play.replaceChildren(_icon(ICONS[playing ? 'pause' : 'play']));
  play.title = playing ? 'Pause (A)' : 'Continue (A)';
  play.setAttribute('aria-label', playing ? 'Pause' : 'Continue');
  const r = _rate();
  rate.textContent = `${String(Math.round(r * 10) / 10)}×`;
  rate.title = `Reading speed ${r}× · click to change`;
  ctx.onState?.();
}

// ── Set-up ────────────────────────────────────────────────────────────────────
/** A new document: forget the old one's text and stop reading. */
export function resetReadingTools() {
  stopReadAloud();
  _docToken++;
  _pending.clear();
  _ready.clear();
  _metaLang = '';
  refreshReadingTools();
}

export function initReadingTools(context) {
  ctx = context;
  _stage = document.getElementById('viewerStage');
  _container = document.getElementById('viewerContainer');
  if (!_stage || !_container) return;

  // While reading, a click on the text moves reading there.
  _container.addEventListener('click', async e => {
    if (e.button !== 0 || !_reading) return;
    if (document.body.classList.contains('presenting')) return;
    if (e.target.closest?.('a, button, input, select, textarea, .annotationLayer section')) return;
    const sel = window.getSelection?.();
    if (sel && !sel.isCollapsed) return;
    const pos = await _lineAtPoint(e.clientX, e.clientY);
    const rp = pos && _readPos(pos);
    if (!_reading || !rp?.sentences.length) return;
    _navSeq++;
    Object.assign(_reading, rp);
    _speakCurrent();
  });

  window.addEventListener('resize', () => refreshReadingTools(true));
  const later = () => requestAnimationFrame(() => requestAnimationFrame(() => refreshReadingTools(true)));
  for (const evt of ['scalechanging', 'rotationchanging', 'spreadmodechanged', 'scrollmodechanged', 'pagesinit', 'pagerendered']) {
    ctx.eventBus.on(evt, later);
  }

  // Speech outlives the tab in some browsers: stop it when the viewer goes away.
  window.addEventListener('pagehide', () => { if (_reading) { _gen++; try { _synth.cancel(); } catch { /* ignore */ } } });
}
