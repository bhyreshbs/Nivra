/**
 * Lines, paragraphs and sentences of one PDF page, worked out from the items of
 * PDF.js getTextContent(). Coordinates stay in PDF user space (y grows upwards),
 * so the result does not depend on zoom, rotation or whether the page is drawn.
 * Used by the focus aids (reading ruler, paragraph spotlight) and by read aloud.
 * No DOM here: tests/text-blocks.test.mjs runs it in Node.
 *
 * The items are taken in the order the PDF lists them, which is the reading order
 * in almost every file (column by column). Geometry only decides where a line or a
 * paragraph ends.
 */

/** Text that ends a sentence: . ! ? … : (and closing quotes or brackets after it). */
const SENTENCE_END = /[.!?…:]["'”’)\]]*$/;

/**
 * The box of one upright text item, or null for rotated, mirrored or empty items
 * (those are left out of lines; vertical text has no "line" to follow).
 */
export function itemBox(item) {
  const t = item?.transform;
  if (!Array.isArray(t) || t.length < 6) return null;
  const [a, b, c, d, e, f] = t;
  if (!(a > 0) || !(d > 0)) return null;
  if (Math.abs(b) > a * 0.1 || Math.abs(c) > d * 0.1) return null;
  const h = d;
  const w = Math.max(0, Number(item.width) || 0);
  return { x1: e, x2: e + w, y1: f - 0.22 * h, y2: f + 0.88 * h, base: f, h };
}

/**
 * Group text items into lines. A line ends where PDF.js marks an end of line, where
 * the text drops to another baseline, or where it jumps back left or across a wide
 * gap (a column gutter).
 */
export function buildLines(items = []) {
  const lines = [];
  let cur = null;
  let breakNext = false;
  let spaceNext = false;

  for (const item of items) {
    if (typeof item?.str !== 'string') continue;          // marked-content markers
    const box = itemBox(item);
    const text = item.str.replace(/\s+/g, ' ');
    if (!box || !text.trim()) {
      if (text) spaceNext = true;
      if (item.hasEOL) breakNext = true;
      continue;
    }

    const h = Math.max(box.h, cur?.h || 0);
    const sameLine = cur && !breakNext &&
      Math.abs(box.base - cur.base) <= 0.5 * h &&
      box.x1 >= cur.x2 - 0.5 * h &&
      box.x1 - cur.x2 <= 2.5 * h;

    if (sameLine) {
      const gap = box.x1 - cur.x2;
      if ((spaceNext || gap > 0.12 * h) && !cur.text.endsWith(' ') && !text.startsWith(' ')) {
        cur.text += ' ';
      }
      cur.text += text;
      cur.x1 = Math.min(cur.x1, box.x1);
      cur.x2 = Math.max(cur.x2, box.x2);
      cur.y1 = Math.min(cur.y1, box.y1);
      cur.y2 = Math.max(cur.y2, box.y2);
      // The baseline and size of a line are those of its main (largest) text.
      if (box.h > cur.h) { cur.h = box.h; cur.base = box.base; }
    } else {
      cur = { ...box, text };
      lines.push(cur);
    }
    breakNext = !!item.hasEOL;
    spaceNext = false;
  }

  for (const line of lines) line.text = line.text.trim();
  return lines.filter(line => line.text);
}

/** Does `line` carry on the paragraph `p`, whose last line is `prev`? */
function _continues(p, prev, line) {
  const h = Math.max(prev.h, line.h);
  const ratio = line.h / prev.h;
  if (ratio < 0.8 || ratio > 1.25) return false;            // heading ↔ body text

  const step = prev.base - line.base;                        // how far down the next line sits
  if (step < 0.5 * h) return false;                          // not below: another column or block
  const usual = p.step || 0;
  if (usual ? step > usual * 1.35 + 0.1 * h : step > 1.9 * h) return false;  // extra space: new paragraph

  const overlap = Math.min(p.x2, line.x2) - Math.max(p.x1, line.x1);
  if (overlap <= 0) return false;                            // side by side, not one under another

  const width = p.x2 - p.x1;
  if (SENTENCE_END.test(prev.text)) {
    // A sentence that stops well short of the right edge ends the paragraph,
    // and so does an indented first line after a full stop.
    if (prev.x2 < p.x2 - Math.max(3 * h, 0.12 * width)) return false;
    if (line.x1 - p.x1 > 1.2 * h) return false;
  }
  return true;
}

/**
 * Group lines into paragraphs. Each paragraph has its box, its text (lines joined,
 * words split by a line-end hyphen put back together) and, for every line, the
 * [start, end) range of that line in the text.
 */
export function buildParagraphs(lines = []) {
  const paragraphs = [];
  let p = null;
  let prev = null;

  for (const line of lines) {
    if (p && _continues(p, prev, line)) {
      const step = prev.base - line.base;
      p.step = p.step ? Math.min(p.step, step) : step;
      p.lines.push(line);
      p.x1 = Math.min(p.x1, line.x1);
      p.x2 = Math.max(p.x2, line.x2);
      p.y1 = Math.min(p.y1, line.y1);
      p.y2 = Math.max(p.y2, line.y2);
    } else {
      p = { lines: [line], x1: line.x1, x2: line.x2, y1: line.y1, y2: line.y2, step: 0 };
      paragraphs.push(p);
    }
    prev = line;
  }

  for (const para of paragraphs) {
    let text = '';
    para.ranges = [];
    para.lines.forEach((line, i) => {
      if (i > 0) {
        // "exam-" + "ple" → "example"; anything else gets a space.
        if (/[A-Za-zÀ-ÿ]-$/.test(text) && /^[a-zà-ÿ]/.test(line.text)) {
          text = text.slice(0, -1);
          const last = para.ranges[para.ranges.length - 1];
          last[1] = Math.min(last[1], text.length);
        } else {
          text += ' ';
        }
      }
      const start = text.length;
      text += line.text;
      para.ranges.push([start, text.length]);
    });
    para.text = text;
    delete para.step;
  }
  return paragraphs;
}

/** Lines and paragraphs of a page from its getTextContent() result. */
export function pageBlocks(textContent) {
  const lines = buildLines(textContent?.items || []);
  const paragraphs = buildParagraphs(lines);
  // Each line knows its paragraph, for "move the ruler to the next line".
  paragraphs.forEach((para, pi) => para.lines.forEach((line, li) => {
    line.para = pi;
    line.index = li;
  }));
  return { lines: paragraphs.flatMap(p => p.lines), paragraphs };
}

const MAX_CHUNK = 240;

/** Split a long piece of text at a comma (else a space) so no chunk passes `max` characters. */
function _splitLong(text, start, max) {
  const out = [];
  let s = start;
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(', ', max);
    if (cut < max * 0.4) cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.4) cut = max;
    else cut += 1;
    out.push({ start: s, end: s + cut });
    s += cut;
    rest = rest.slice(cut);
  }
  if (rest.trim()) out.push({ start: s, end: s + rest.length });
  return out;
}

/**
 * Sentences of a paragraph, as {start, end, text} ranges of `text`. Long sentences
 * are cut into pieces of at most `max` characters: some speech engines stop on very
 * long utterances, and short pieces keep the highlight close to the voice.
 */
export function splitSentences(text = '', max = MAX_CHUNK) {
  let pieces;
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    pieces = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)]
      .map(s => ({ start: s.index, end: s.index + s.segment.length }));
  } else {
    pieces = [];
    const re = /[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g;
    let m;
    while ((m = re.exec(text)) && m[0]) pieces.push({ start: m.index, end: m.index + m[0].length });
  }

  const out = [];
  for (const piece of pieces) {
    let { start, end } = piece;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (start >= end) continue;
    for (const part of _splitLong(text.slice(start, end), start, max)) {
      let { start: s, end: e } = part;
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      if (s < e) out.push({ start: s, end: e, text: text.slice(s, e) });
    }
  }
  return out;
}

/** Indexes of the paragraph's lines that a [start, end) range of its text touches. */
export function linesInRange(para, start, end) {
  const hit = [];
  para.ranges.forEach(([s, e], i) => {
    if (s < end && e > start) hit.push(i);
  });
  return hit;
}

/** The smallest box around some boxes. */
export function unionBox(boxes) {
  if (!boxes.length) return null;
  return {
    x1: Math.min(...boxes.map(b => b.x1)),
    x2: Math.max(...boxes.map(b => b.x2)),
    y1: Math.min(...boxes.map(b => b.y1)),
    y2: Math.max(...boxes.map(b => b.y2)),
  };
}
