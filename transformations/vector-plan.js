/**
 * Nivra — vector export plan
 * ─────────────────────────────────────────────────────────────────────────────
 * "Download in this mode" keeps every page's original vector content (text stays
 * sharp and selectable) and recolours it with PDF blend modes: full-page
 * rectangles painted over the page with /BM Multiply, Screen, Difference, ...
 * Each one is a per-pixel function of what is already on the page, so a short
 * stack of them reproduces the on-screen CSS filters exactly (brightness,
 * contrast, invert, the Sepia / Custom paper colours) or very closely (Smart
 * Dark, grayscale; High Contrast without its small saturation boost).
 *
 * This module is pure maths (no DOM, no PDF), so it is unit-tested in Node.
 *
 * A step is { bm, rgb: [r, g, b] (0..1), ca?: opacity }. On a channel value x
 * of the page so far, painting the step's colour s gives:
 *   Multiply    x·s                  Screen      x + s − x·s
 *   Difference  |x − s|              Normal      x·(1 − ca) + s·ca
 *   ColorDodge  min(1, x / (1 − s))  ColorBurn   max(0, 1 − (1 − x) / s)
 *   Saturation  gray of x's luminosity when s is a gray (non-separable)
 */

import { paperTransfer } from './paper.js';

const EPS = 1e-4;
const clamp01 = v => Math.min(1, Math.max(0, v));
const gray = v => [v, v, v];

/** CSS brightness(b): x·b. */
export function brightnessSteps(brightness) {
  const b = brightness / 100;
  if (Math.abs(b - 1) < EPS) return [];
  if (b < 1) return [{ bm: 'Multiply', rgb: gray(clamp01(b)) }];
  return [{ bm: 'ColorDodge', rgb: gray(1 - 1 / b) }];
}

/** CSS contrast(c): (x − ½)·c + ½. */
export function contrastSteps(contrast) {
  const c = contrast / 100;
  if (Math.abs(c - 1) < EPS) return [];
  // Less contrast: fade towards mid-gray.
  if (c < 1) return [{ bm: 'Normal', rgb: gray(0.5), ca: 1 - Math.max(0, c) }];
  // More: ColorBurn stretches about white (x → 1 − (1 − x)·m), then ColorDodge
  // scales about black (x → x·n). With m = 2c/(c+1) and n = (c+1)/2 the result is
  // c·x + (1 − c)/2, clamped to 0..1 at the same points as the CSS filter.
  const m = 2 * c / (c + 1);
  const n = (c + 1) / 2;
  return [{ bm: 'ColorBurn', rgb: gray(1 / m) }, { bm: 'ColorDodge', rgb: gray(1 - 1 / n) }];
}

/**
 * Per channel: x → intercept + slope·x (the Sepia / Custom duotone).
 * A negative slope first flips that channel (Difference with 1 there, 0 elsewhere);
 * then Multiply by m and Screen with a give a + m·(1 − a)·x, so m = slope / (1 − a).
 */
export function affineSteps(slope, intercept) {
  const flip = slope.map(s => (s < 0 ? 1 : 0));
  const s = slope.map(Math.abs);
  const a = intercept.map((v, i) => clamp01(flip[i] ? v + slope[i] : v));
  const m = a.map((ai, i) => (ai >= 1 - EPS ? 0 : clamp01(s[i] / (1 - ai))));
  const steps = [];
  if (flip.some(Boolean))            steps.push({ bm: 'Difference', rgb: flip });
  if (m.some(v => v < 1 - EPS))      steps.push({ bm: 'Multiply',   rgb: m });
  if (a.some(v => v > EPS))          steps.push({ bm: 'Screen',     rgb: a });
  return steps;
}

/**
 * @param {{mode:string, brightness?:number, contrast?:number, paper?:{bg:string,text:string}|null}} o
 * @returns {{
 *   lumInvert: boolean,      // first flip light ↔ dark keeping hues (Smart Dark's look)
 *   steps: Array<{bm:string, rgb:number[], ca?:number}>,
 *   pipeline: boolean,       // Smart Dark pipeline: photographs keep their real colours
 *   skipDarkPages: boolean,  // pages that are already dark are left as they are
 *   identity: boolean,       // nothing to do: the original file is the export
 * }}
 */
export function vectorPlan({ mode, brightness = 100, contrast = 100, paper = null }) {
  let lumInvert = false, pipeline = false, skipDarkPages = false;
  let steps = [];

  switch (mode) {
    case 'true-invert':
      steps = [{ bm: 'Difference', rgb: gray(1) }];
      break;
    case 'grayscale':
      steps = [{ bm: 'Saturation', rgb: gray(0.5) }];
      break;
    case 'high-contrast':   // contrast(180%) brightness(0.9) [saturate(1.2) has no blend-mode form]
      steps = [...contrastSteps(180), ...brightnessSteps(90)];
      break;
    case 'smart-dark':
      pipeline = skipDarkPages = lumInvert = true;
      break;
    case 'sepia':
    case 'custom': {
      if (!paper) break;
      pipeline = true;
      const { hueRotate, funcs } = paperTransfer(paper.bg, paper.text);
      const slope = funcs.map(f => f.slope);
      const icpt  = funcs.map(f => f.intercept);
      // Dark paper: text + (bg − text)·x' on the hue-rotated page equals
      // bg + (text − bg)·(the page with light and dark swapped).
      skipDarkPages = lumInvert = hueRotate !== 0;
      steps = lumInvert
        ? affineSteps(slope.map(v => -v), icpt.map((v, i) => v + slope[i]))
        : affineSteps(slope, icpt);
      break;
    }
    default: // 'original'
      break;
  }

  steps.push(...brightnessSteps(brightness), ...contrastSteps(contrast));
  return { lumInvert, steps, pipeline, skipDarkPages, identity: !lumInvert && !steps.length };
}

/**
 * What a separable step does to one channel value (tests and documentation).
 * @returns {number}
 */
export function blendChannel(bm, x, s, ca = 1) {
  let r;
  switch (bm) {
    case 'Multiply':   r = x * s; break;
    case 'Screen':     r = x + s - x * s; break;
    case 'Difference': r = Math.abs(x - s); break;
    case 'ColorDodge': r = x === 0 ? 0 : (x >= 1 - s ? 1 : x / (1 - s)); break;
    case 'ColorBurn':  r = x === 1 ? 1 : (1 - x >= s ? 0 : 1 - (1 - x) / s); break;
    case 'Normal':     r = s; break;
    default: throw new Error(`not separable: ${bm}`);
  }
  return x * (1 - ca) + r * ca;
}
