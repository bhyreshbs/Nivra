/**
 * Nivra — printing on paper that is not the PDF's own size
 * ─────────────────────────────────────────────────────────────────────────────
 * A Letter page on A4 paper (or slides on either) leaves strips the page does not
 * reach. On a dark or tinted page they stay glaring white, so the page's own
 * background is carried on to the edges of the sheet.
 */

const A4 = [595.28, 841.89];
const LETTER = [612, 792];
// Where printers hold Letter paper (Unicode CLDR); A4 everywhere else.
const LETTER_REGIONS = 'BZ CA CL CO CR GT MX NI PA PH PR SV US VE'.split(' ');

/**
 * The usual paper here, in points. Browsers do not tell a page which paper the
 * printer has; the time zone is a better guide than the language (English
 * browsers are used everywhere).
 */
export function localPaper(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const zones = LETTER_REGIONS.flatMap(r => {
    const l = new Intl.Locale(`und-${r}`);
    return l.getTimeZones?.() ?? l.timeZones ?? [];
  });
  return zones.includes(timeZone) ? LETTER : A4;
}

/**
 * Put a w × h page on a sheet, turned the same way as the page.
 * @returns {{width:number, height:number, scale:number}|null} null when the page
 *          already has the shape of the sheet
 */
export function fitSheet(w, h, sheet) {
  const [width, height] = w > h ? [sheet[1], sheet[0]] : sheet;
  if (Math.abs((w / h) / (width / height) - 1) < 0.005) return null;
  return { width, height, scale: Math.min(width / w, height / h) };
}

/** The commonest colour (0..1 per channel) in RGBA pixels, near shades taken together. */
export function commonColour(pixels) {
  const bins = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const key = (pixels[i] >> 4) << 8 | (pixels[i + 1] >> 4) << 4 | pixels[i + 2] >> 4;
    let b = bins.get(key);
    if (!b) bins.set(key, b = [0, 0, 0, 0]);
    b[0] += pixels[i]; b[1] += pixels[i + 1]; b[2] += pixels[i + 2]; b[3]++;
  }
  let top = [255, 255, 255, 1];
  let most = 0;
  for (const b of bins.values()) if (b[3] > most) { most = b[3]; top = b; }
  return [0, 1, 2].map(c => top[c] / top[3] / 255);
}

/** The background a rendered page has along its edges. */
export function edgeColour(canvas) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  // 2px strips, 2px in: the outermost pixels can be half covered.
  const strips = [[2, 2, w - 4, 2], [2, h - 4, w - 4, 2], [2, 2, 2, h - 4], [w - 4, 2, 2, h - 4]]
    .map(r => ctx.getImageData(...r).data);
  const all = new Uint8ClampedArray(strips.reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const s of strips) { all.set(s, at); at += s.length; }
  return commonColour(all);
}
