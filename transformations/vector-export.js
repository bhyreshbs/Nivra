/**
 * Nivra — vector "Download in this mode"
 * ─────────────────────────────────────────────────────────────────────────────
 * Rewrites the PDF itself instead of photographing its pages. Each page becomes:
 *
 *   white sheet
 *   the original page, untouched (moved into a Form XObject), plus its drawn
 *     markup annotations (highlights, ink, shapes, stamps) — together /NivraPage
 *   [Smart Dark / dark paper: the page with light and dark swapped, painted with
 *    /BM /Luminosity so hues are kept]
 *   full-page blend rectangles from vector-plan.js (colours, brightness, contrast)
 *   photographs: the original page again, clipped to each picture
 *
 * so text, lines and fonts stay vector: sharp at any zoom or print size, and
 * still selectable / searchable. Links, bookmarks, metadata and the rest of the
 * file are kept. Markup annotations keep their comments and popups but are
 * drawn as part of the page, so they are recoloured with it, as on screen;
 * links and form fields stay as they are.
 *
 * Throws when the file cannot be rewritten (encrypted, damaged, unusual
 * content encoding); pdf-export.js then falls back to page images.
 */

import { vectorPlan } from './vector-plan.js';
import { fitSheet, edgeColour } from './print-paper.js';

const PDF_LIB_URL = new URL('../vendor/pdf-lib/pdf-lib.esm.min.mjs', import.meta.url).href;
const DECIDE_MAX_SIDE = 1000;   // px: offscreen render used only to classify unseen pages
const EDGE_MAX_SIDE = 240;      // px: offscreen render used only to read a page's background
const AS_IS = { lumInvert: false, steps: [] };

/**
 * @param {PDFDocumentProxy} pdfDoc — the open document (PDF.js)
 * @param {{mode:string, brightness:number, contrast:number, paper:{bg:string,text:string}|null,
 *          onProgress?:(done:number,total:number)=>void,
 *          sheet?:number[]|null,
 *          decide?:(pdfDoc, pageNumber:number)=>Promise<{pageClass:string, photos:number[][]}>,
 *          edge?:(pdfDoc, pageNumber:number)=>Promise<number[]>}} opts
 *        sheet  — for printing: [width, height] in points of the paper. Each page is centred
 *                 on it and its background carried on to the paper's edges.
 *        decide — Smart Dark page decision; edge — a page's background colour (replaceable in tests)
 * @returns {Promise<Blob>}
 */
export async function exportVectorPdf(pdfDoc, {
  mode, brightness, contrast, paper, onProgress, sheet = null, decide = _decide, edge = _edge,
}) {
  const plan = vectorPlan({ mode, brightness, contrast, paper });
  const bytes = await pdfDoc.getData();
  if (plan.identity) return new Blob([bytes], { type: 'application/pdf' });

  const lib = await import(PDF_LIB_URL);
  const { PDFDocument, PDFName } = lib;
  // Throws EncryptedPDFError for encrypted files: their streams cannot be rewritten.
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = doc.getPages();
  if (pages.length !== pdfDoc.numPages) throw new Error('page count differs from the viewer');

  const ctx = doc.context;
  const N = PDFName.of;
  const writer = new PageWriter(ctx);
  const shared = _sharedContentRefs(lib, ctx, pages);

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);

    const visible = _visibleBox(pages[i]);
    const fit = sheet && fitSheet(visible.width, visible.height, sheet);
    let recolour = plan;
    let photos = [];
    if (plan.pipeline) {
      const decision = await decide(pdfDoc, i + 1);
      if (plan.skipDarkPages && decision.pageClass === 'dark-bg') {   // left alone, as on screen
        if (!fit) continue;
        recolour = AS_IS;
      } else {
        photos = decision.photos;
      }
    }

    const node = pages[i].node;
    // On a sheet only the visible part counts: what is cropped off must not show beside it.
    const box = fit ? visible : pages[i].getMediaBox();
    const area = fit ? _sheetArea(box, fit, await edge(pdfDoc, i + 1)) : _pageArea(box);
    // The page as the viewer shows it: its content plus its drawn markup
    // (highlights, ink, shapes, stamps), so the markup is recoloured with it.
    const form = _withMarkup(lib, ctx, writer, node, box, _pageToForm(lib, ctx, node, box, shared));

    const xobjects = { NivraPage: form };
    if (recolour.lumInvert) xobjects.NivraInv = writer.invertedForm(form, area);

    node.set(N('Resources'), ctx.obj({
      XObject: xobjects,
      ExtGState: writer.gstates(recolour),
    }));
    node.set(N('Contents'), ctx.register(ctx.flateStream(writer.content(recolour, area, photos))));
    // Blend in RGB (a CMYK page would otherwise blend subtractively in some readers).
    node.set(N('Group'), ctx.obj({ Type: 'Group', S: 'Transparency', CS: 'DeviceRGB' }));

    if (fit) {
      const o = area.outer;
      const s = area.scale;
      for (const b of ['BleedBox', 'TrimBox', 'ArtBox']) node.delete(N(b));
      pages[i].setMediaBox(o.x * s, o.y * s, o.width * s, o.height * s);
      pages[i].setCropBox(o.x * s, o.y * s, o.width * s, o.height * s);
      pages[i].scaleAnnotations(s, s);
    }
  }

  // Print at actual size by default. Browsers otherwise shrink the page to the
  // printable area, leaving a white frame around a dark or tinted page.
  const prefs = doc.catalog.lookupMaybe(N('ViewerPreferences'), lib.PDFDict) ?? ctx.obj({});
  prefs.set(N('PrintScaling'), N('None'));
  doc.catalog.set(N('ViewerPreferences'), prefs);

  const out = await doc.save({ updateFieldAppearances: false });
  return new Blob([out], { type: 'application/pdf' });
}

// ─── Page decisions (Smart Dark pipeline) ─────────────────────────────────────

async function _decide(pdfDoc, pageNumber) {
  const { getVectorDecision, hasDecision } = await import('./smart-dark/index.js');
  const page = await pdfDoc.getPage(pageNumber);
  if (hasDecision(pageNumber)) return getVectorDecision(page, null, null);

  // Never displayed: classify it from a small offscreen render.
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(2, DECIDE_MAX_SIDE / Math.max(base.width, base.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
    return await getVectorDecision(page, canvas, viewport);
  } finally {
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}

/** The background along a page's edges, from a small offscreen render of the original. */
async function _edge(pdfDoc, pageNumber) {
  const page = await pdfDoc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: EDGE_MAX_SIDE / Math.max(base.width, base.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(8, Math.floor(viewport.width));
  canvas.height = Math.max(8, Math.floor(viewport.height));
  try {
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
    return edgeColour(canvas);
  } finally {
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}

// ─── Where a page is painted ──────────────────────────────────────────────────
//
// outer: everything that gets painted and recoloured, in the page's own units
// ground: what lies under the page; scale: page units → sheet

/** What a reader shows of the page: its crop box, within the media box. */
function _visibleBox(page) {
  const m = page.getMediaBox();
  const c = page.getCropBox();
  const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
  const width = Math.min(m.x + m.width, c.x + c.width) - x;
  const height = Math.min(m.y + m.height, c.y + c.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : m;
}

const _pageArea = box => ({ box, outer: box, ground: _sheet(_rect(box)), scale: 1 });

function _sheetArea(box, { width, height, scale }, colour) {
  const w = width / scale, h = height / scale;
  const outer = { x: box.x - (w - box.width) / 2, y: box.y - (h - box.height) / 2, width: w, height: h };
  // White under the page itself, a little short of its edge: where a dark page meets
  // its dark surround, white reaching the seam would show as a hairline.
  const inner = { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: box.height - 2 };
  const ground = `q ${colour.map(_n).join(' ')} rg ${_rect(outer)} f 1 g ${_rect(inner)} f Q`;
  return { box, outer, ground, scale };
}

// ─── The original page as a Form XObject ──────────────────────────────────────

/** Content-stream refs used by more than one page (those must be copied, not reused). */
function _sharedContentRefs({ PDFName, PDFArray, PDFRef }, ctx, pages) {
  const seen = new Set(), shared = new Set();
  const note = r => {
    if (!(r instanceof PDFRef)) return;
    const key = r.toString();
    (seen.has(key) ? shared : seen).add(key);
  };
  for (const p of pages) {
    const c = p.node.get(PDFName.of('Contents'));
    note(c);
    const v = c && ctx.lookup(c);
    if (v instanceof PDFArray) v.asArray().forEach(note);
  }
  return shared;
}

function _pageToForm(lib, ctx, node, box, shared) {
  const { PDFName, PDFArray, PDFRef, PDFRawStream, PDFStream, decodePDFRawStream } = lib;
  const N = PDFName.of;
  const formEntries = {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [box.x, box.y, box.x + box.width, box.y + box.height],
  };
  const resources = node.getInheritableAttribute(N('Resources')) ?? ctx.obj({});
  const group = node.get(N('Group'));

  const contentsRef = node.get(N('Contents'));
  const contents = contentsRef ? ctx.lookup(contentsRef) : undefined;

  const finish = dict => {
    for (const [k, v] of Object.entries(formEntries)) dict.set(N(k), ctx.obj(v));
    dict.set(N('Resources'), resources);
    if (group) dict.set(N('Group'), group);
  };

  // One stream, used by this page only: turn it into the form in place (no re-encoding).
  if (contentsRef instanceof PDFRef && contents instanceof PDFStream && !shared.has(contentsRef.toString())) {
    finish(contents.dict);
    return contentsRef;
  }

  // Otherwise decode and join the streams (a page's streams form one program:
  // an operator or a q … Q pair may span two of them).
  const parts = [];
  const list = contents instanceof PDFArray ? contents.asArray() : (contents ? [contentsRef] : []);
  for (const el of list) {
    const s = ctx.lookup(el);
    if (!(s instanceof PDFStream)) continue;
    parts.push(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents());
    parts.push(new Uint8Array([0x0a]));
    if (el instanceof PDFRef && !shared.has(el.toString())) ctx.delete(el);
  }
  const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { joined.set(p, at); at += p.length; }

  const form = ctx.flateStream(joined);
  finish(form.dict);
  return ctx.register(form);
}

// ─── Markup annotations ───────────────────────────────────────────────────────
//
// The viewer paints annotation appearances into the page canvas, so on screen a
// highlight is recoloured with the page. A reader paints them on top of the page
// instead: left alone, a yellow /Multiply highlight would land on the already
// recoloured (e.g. dark) page and turn into a black band. So each drawn markup
// annotation is painted into the page source here, and the annotation itself
// keeps its place, comment and popup but gets an empty appearance.
// Note and attachment icons are painted the same way (they stay clickable).
// Links and form fields are left as they are.

const MARKUP = new Set([
  'Highlight', 'Underline', 'Squiggly', 'StrikeOut', 'Ink', 'Square', 'Circle',
  'Line', 'Polygon', 'PolyLine', 'FreeText', 'Stamp', 'Caret', 'Text', 'FileAttachment',
]);
const TEXT_MARKUP = new Set(['Highlight', 'Underline', 'Squiggly', 'StrikeOut']);
const NOT_SHOWN = 1 | 2 | 32;   // Invisible, Hidden, NoView: the viewer does not draw these

/** A form drawing `pageForm` and then the page's markup; `pageForm` when there is none. */
function _withMarkup(lib, ctx, writer, node, box, pageForm) {
  const { PDFName, PDFArray, PDFDict } = lib;
  const N = PDFName.of;
  const annots = ctx.lookup(node.get(N('Annots')));
  if (!(annots instanceof PDFArray)) return pageForm;

  const ops = ['/NivraOrig Do'];
  const xobjects = { NivraOrig: pageForm };
  const gstates = {};
  const props = {};
  let k = 0;

  for (const el of annots.asArray()) {
    const a = ctx.lookup(el);
    if (!(a instanceof PDFDict)) continue;
    const subtype = _name(lib, ctx.lookup(a.get(N('Subtype'))));
    if (!MARKUP.has(subtype)) continue;
    if ((_num(lib, ctx.lookup(a.get(N('F')))) ?? 0) & NOT_SHOWN) continue;
    const r = _nums(lib, ctx, a.get(N('Rect')));
    if (r?.length !== 4) continue;
    const rect = [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
    const quads = _nums(lib, ctx, a.get(N('QuadPoints')));
    if (TEXT_MARKUP.has(subtype) && !(quads?.length >= 8)) continue;   // not drawn on screen either

    let draw = null;
    const apRef = _normalAppearance(lib, ctx, a);
    if (apRef) {
      const ap = ctx.lookup(apRef);
      const bbox = _nums(lib, ctx, ap.dict.get(N('BBox'))) ?? [0, 0, rect[2] - rect[0], rect[3] - rect[1]];
      const matrix = _nums(lib, ctx, ap.dict.get(N('Matrix'))) ?? [1, 0, 0, 1, 0, 0];
      xobjects[`NivraA${k}`] = apRef;
      draw = `${appearanceMatrix(rect, bbox, matrix).map(_n).join(' ')} cm /NivraA${k} Do`;
    } else if (subtype === 'Highlight') {
      // No appearance: the viewer draws one itself (fill colour, /Multiply, /CA).
      const colour = _nums(lib, ctx, a.get(N('C'))) ?? [1, 1, 0];
      const fill = { 1: 'g', 3: 'rg', 4: 'k' }[colour.length];
      if (fill) {
        gstates[`NivraH${k}`] = writer.gstate('Multiply', _num(lib, ctx.lookup(a.get(N('CA')))) ?? 1);
        const paths = [];
        for (let q = 0; q + 8 <= quads.length; q += 8) {
          const p = quads.slice(q, q + 8).map(_n);
          paths.push(`${p[0]} ${p[1]} m ${p[2]} ${p[3]} l ${p[6]} ${p[7]} l ${p[4]} ${p[5]} l h`);
        }
        draw = `/NivraH${k} gs ${colour.map(_n).join(' ')} ${fill} ${paths.join(' ')} f`;
      }
    }
    if (!draw) continue;

    const oc = a.get(N('OC'));
    if (oc) {
      props[`NivraOC${k}`] = oc;
      ops.push(`/OC /NivraOC${k} BDC q ${draw} Q EMC`);
    } else {
      ops.push(`q ${draw} Q`);
    }
    // Keep the annotation (comment, popup, position) but stop the reader drawing it again.
    a.set(N('AP'), ctx.obj({ N: writer.emptyAppearance() }));
    a.delete(N('AS'));
    k++;
  }
  if (!k) return pageForm;

  return ctx.register(ctx.flateStream(ops.join('\n'), {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [box.x, box.y, box.x + box.width, box.y + box.height],
    Resources: { XObject: xobjects, ExtGState: gstates, Properties: props },
  }));
}

/** Ref of the annotation's normal appearance stream (the /AS state when there are several). */
function _normalAppearance({ PDFName, PDFDict, PDFStream, PDFRef }, ctx, annot) {
  const N = PDFName.of;
  const ap = ctx.lookup(annot.get(N('AP')));
  if (!(ap instanceof PDFDict)) return null;
  let ref = ap.get(N('N'));
  const v = ctx.lookup(ref);
  if (v instanceof PDFDict && !(v instanceof PDFStream)) {
    const state = ctx.lookup(annot.get(N('AS')));
    if (!(state instanceof PDFName)) return null;
    ref = v.get(state);
  }
  return ref instanceof PDFRef && ctx.lookup(ref) instanceof PDFStream ? ref : null;
}

/** Maps the appearance's (transformed) BBox onto the annotation's Rect — as PDF.js does. */
export function appearanceMatrix(rect, bbox, [a, b, c, d, e, f]) {
  const xs = [], ys = [];
  for (const [x, y] of [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[0], bbox[3]], [bbox[2], bbox[3]]]) {
    xs.push(a * x + c * y + e);
    ys.push(b * x + d * y + f);
  }
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  if (minX === maxX || minY === maxY) return [1, 0, 0, 1, rect[0], rect[1]];
  const sx = (rect[2] - rect[0]) / (maxX - minX);
  const sy = (rect[3] - rect[1]) / (maxY - minY);
  return [sx, 0, 0, sy, rect[0] - minX * sx, rect[1] - minY * sy];
}

const _name = ({ PDFName }, v) => (v instanceof PDFName ? v.decodeText() : null);
const _num = ({ PDFNumber }, v) => (v instanceof PDFNumber ? v.asNumber() : null);
function _nums(lib, ctx, v) {
  const arr = ctx.lookup(v);
  if (!(arr instanceof lib.PDFArray)) return null;
  const out = arr.asArray().map(x => _num(lib, ctx.lookup(x)));
  return out.every(x => x !== null && Number.isFinite(x)) ? out : null;
}

// ─── The new page content ─────────────────────────────────────────────────────

class PageWriter {
  constructor(ctx) {
    this.ctx = ctx;
    this._gs = new Map();      // "BM|ca" → ExtGState ref, shared by all pages
  }

  /** A shared ExtGState with blend mode `bm` and opacity `ca`. */
  gstate(bm, ca = 1) {
    const key = `${bm}|${ca}`;
    let ref = this._gs.get(key);
    if (!ref) {
      ref = this.ctx.register(this.ctx.obj({ Type: 'ExtGState', BM: bm, ca: +_n(ca), CA: +_n(ca) }));
      this._gs.set(key, ref);
    }
    return ref;
  }

  /** One empty appearance stream, shared by every annotation painted into its page. */
  emptyAppearance() {
    this._empty ??= this.ctx.register(this.ctx.flateStream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1] }));
    return this._empty;
  }

  /** ExtGState resources for a page: /NivraG0.. per step, /NivraLum for the inverted copy. */
  gstates(plan) {
    const out = {};
    plan.steps.forEach((s, i) => { out[`NivraG${i}`] = this.gstate(s.bm, s.ca ?? 1); });
    if (plan.lumInvert) out.NivraLum = this.gstate('Luminosity');
    return out;
  }

  /** The page with light and dark swapped (an isolated group, so it is opaque). */
  invertedForm(pageForm, { outer, ground }) {
    const rect = _rect(outer);
    const content = `${ground} /NivraPage Do /NivraDiff gs 1 g ${rect} f`;
    const form = this.ctx.flateStream(content, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [outer.x, outer.y, outer.x + outer.width, outer.y + outer.height],
      Group: { Type: 'Group', S: 'Transparency', I: true, CS: 'DeviceRGB' },
      Resources: {
        XObject: { NivraPage: pageForm },
        ExtGState: { NivraDiff: this.gstate('Difference') },
      },
    });
    return this.ctx.register(form);
  }

  content(plan, { box, outer, ground, scale }, photos) {
    const rect = _rect(outer);
    const ops = ['q', ground, '/NivraPage Do'];
    if (scale !== 1) ops.splice(1, 0, `${scale.toFixed(6)} 0 0 ${scale.toFixed(6)} 0 0 cm`);
    if (plan.lumInvert) ops.push('q /NivraLum gs /NivraInv Do Q');
    plan.steps.forEach((s, i) => {
      ops.push(`q /NivraG${i} gs ${s.rgb.map(_n).join(' ')} rg ${rect} f Q`);
    });
    // Photographs: the untouched page again, clipped to each picture.
    for (const [a, b, c, d, e, f] of photos) {
      const pt = (x, y) => `${_n(a * x + c * y + e)} ${_n(b * x + d * y + f)}`;
      ops.push(`q ${pt(0, 0)} m ${pt(1, 0)} l ${pt(1, 1)} l ${pt(0, 1)} l h W n ${_sheet(_rect(box))} /NivraPage Do Q`);
    }
    ops.push('Q');
    return ops.join('\n');
  }
}

// White paper under the page. In its own q … Q: the page must start with the
// default graphics state (black fill), as many files never set a colour for text.
const _sheet = rect => `q 1 g ${rect} f Q`;
const _rect = box => `${_n(box.x)} ${_n(box.y)} ${_n(box.width)} ${_n(box.height)} re`;
const _n = v => {
  const r = Math.round(v * 10000) / 10000;
  return Object.is(r, -0) ? '0' : String(r);
};
