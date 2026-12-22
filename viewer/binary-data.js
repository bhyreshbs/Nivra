/**
 * Where PDF.js loads its data files from: standard fonts, CMaps, WASM decoders and
 * the CMYK ICC profile (all copied by build.js).
 */

/** getDocument() options for the data files, given the URL of the pdfjs/ folder. */
export function binaryDataOptions(pdfjsUrl) {
  return {
    standardFontDataUrl: pdfjsUrl + 'web/standard_fonts/',
    cMapUrl:             pdfjsUrl + 'web/cmaps/',
    cMapPacked:          true,
    // WASM image/colour decoders + CMYK ICC profile (copied by build.js).
    // Without these, JPEG2000 / JBIG2 images render blank and ICC colours are off.
    wasmUrl:             pdfjsUrl + 'web/wasm/',
    iccUrl:              pdfjsUrl + 'web/iccs/',
  };
}
