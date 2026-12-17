/**
 * Nivra Paper Colours — Sepia and Custom modes
 * ─────────────────────────────────────────────────────────────────────────────
 * Recolours a page so that white paper becomes the chosen BACKGROUND colour and
 * black ink becomes the chosen TEXT colour, everything in between following
 * along. It is one inline SVG filter, referenced from CSS as url(#nivra-paper):
 *
 *   per channel c ∈ {R,G,B}:  out = text_c + in_c × (background_c − text_c)
 *
 * (feComponentTransfer, type "linear"). Mapping each channel rather than the
 * luminance keeps coloured content coloured: a red link on sepia stays reddish.
 * For a dark background the map flips every channel, which would also flip hues
 * (red → cyan), so a hue-rotate(180°) runs first, the same trick Smart Dark uses.
 *
 * The filter runs on the page's canvas layer only, inside the Smart Dark
 * pipeline (visual-engine.js), so photographs are still shown in their real
 * colours and the text layer, annotations and UI are never recoloured. Changing
 * a colour edits the filter's attributes: every page and thumbnail follows at
 * once, with no re-render.
 */

export const PAPER_FILTER_ID = 'nivra-paper';
export const PAPER_FILTER = `url(#${PAPER_FILTER_ID})`;

/** Warm paper with dark brown ink, as in e-reader sepia themes. */
export const SEPIA = Object.freeze({ bg: '#f4ecd8', text: '#5b4636' });

/** One-tap starting points for the Custom mode. The first is the default. */
export const CUSTOM_PRESETS = Object.freeze([
  { id: 'warm-night', label: 'Warm night', bg: '#1d1813', text: '#e8d5b0' },
  { id: 'amber',      label: 'Amber',      bg: '#000000', text: '#ffb000' },
  { id: 'slate',      label: 'Slate',      bg: '#1f2430', text: '#cfd6e0' },
  { id: 'sage',       label: 'Sage',       bg: '#dfe8d4', text: '#2f3b2a' },
  { id: 'paper',      label: 'Cream',      bg: '#fbf6ea', text: '#222222' },
]);

export const DEFAULT_CUSTOM = Object.freeze({ bg: CUSTOM_PRESETS[0].bg, text: CUSTOM_PRESETS[0].text });

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** '#AbCdEf' → '#abcdef'; anything that is not a 6-digit hex colour → fallback. */
export function cleanHex(value, fallback) {
  return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback;
}

/** '#rrggbb' → [r, g, b] in 0..1. */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
}

/** Relative luminance (sRGB weights, no gamma: only used to compare two colours). */
function _luma([r, g, b]) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

/**
 * The numbers the SVG filter needs for a background / text pair.
 * @returns {{hueRotate:number, funcs:Array<{slope:number, intercept:number}>}}
 */
export function paperTransfer(bg, text) {
  const b = hexToRgb(bg);
  const t = hexToRgb(text);
  const round = v => Math.round(v * 10000) / 10000;
  return {
    hueRotate: _luma(b) < _luma(t) ? 180 : 0,
    funcs: [0, 1, 2].map(i => ({ slope: round(b[i] - t[i]), intercept: round(t[i]) })),
  };
}

/**
 * The same recolouring for export and print (pdf-export.js), done on pixels: a
 * canvas filter can reference an SVG filter only in some browsers, and the result
 * must not depend on that. Same maths as the on-screen filter, applied in sRGB.
 *
 * @param {HTMLCanvasElement} src — the rendered page (not modified)
 * @returns {HTMLCanvasElement} a new canvas of the same size
 */
export function recolourCanvas(src, bg, text) {
  const { hueRotate, funcs } = paperTransfer(bg, text);
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d', { alpha: false, willReadFrequently: true });
  if (hueRotate) ctx.filter = `hue-rotate(${hueRotate}deg)`;
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';

  // One lookup table per channel: 256 entries instead of a multiply per pixel.
  const lut = funcs.map(({ slope, intercept }) => {
    const t = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) t[v] = Math.round((intercept + slope * v / 255) * 255);
    return t;
  });
  const [lr, lg, lb] = lut;

  // In bands, so a 3200 px page never needs one huge ImageData.
  const BAND = 256;
  for (let y = 0; y < out.height; y += BAND) {
    const h = Math.min(BAND, out.height - y);
    const img = ctx.getImageData(0, y, out.width, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]];
    }
    ctx.putImageData(img, 0, y);
  }
  return out;
}

// ─── The SVG filter element ───────────────────────────────────────────────────
const SVG_NS = 'http://www.w3.org/2000/svg';
let _rotate = null;
let _funcs  = null;

function _ensureFilter() {
  if (_funcs && _funcs[0].isConnected) return;
  // Not display:none: Firefox ignores filters defined inside an undisplayed <svg>.
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';

  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.id = PAPER_FILTER_ID;
  // Map in sRGB, the space the page was drawn in (the default, linearRGB, would
  // shift every mid-tone and make anti-aliased text look heavier).
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  _rotate = document.createElementNS(SVG_NS, 'feColorMatrix');
  _rotate.setAttribute('type', 'hueRotate');
  _rotate.setAttribute('values', '0');

  const transfer = document.createElementNS(SVG_NS, 'feComponentTransfer');
  _funcs = ['feFuncR', 'feFuncG', 'feFuncB'].map(tag => {
    const f = document.createElementNS(SVG_NS, tag);
    f.setAttribute('type', 'linear');
    transfer.appendChild(f);
    return f;
  });

  filter.append(_rotate, transfer);
  svg.appendChild(filter);
  document.body.appendChild(svg);
}

/** Point the shared url(#nivra-paper) filter at a background / text pair. */
export function setPaperFilterColors(bg, text) {
  _ensureFilter();
  const { hueRotate, funcs } = paperTransfer(bg, text);
  _rotate.setAttribute('values', String(hueRotate));
  funcs.forEach(({ slope, intercept }, i) => {
    _funcs[i].setAttribute('slope', String(slope));
    _funcs[i].setAttribute('intercept', String(intercept));
  });
}
