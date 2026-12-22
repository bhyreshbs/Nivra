import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// viewer/ is CommonJS to Node (root package.json), so load the module from its source text.
const src = readFileSync(new URL('../viewer/binary-data.js', import.meta.url), 'utf8');
const { binaryDataOptions } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const BASE = 'chrome-extension://id/pdfjs/';

test('the viewer passes PDF.js the folders build.js fills', () => {
  assert.deepEqual(binaryDataOptions(BASE), {
    standardFontDataUrl: BASE + 'web/standard_fonts/',
    cMapUrl:             BASE + 'web/cmaps/',
    cMapPacked:          true,
    wasmUrl:             BASE + 'web/wasm/',
    iccUrl:              BASE + 'web/iccs/',
  });
});
