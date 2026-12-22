import test from 'node:test';
import assert from 'node:assert/strict';

const { exportVectorPdf, appearanceMatrix } = await import('../transformations/vector-export.js');
const lib = await import('../vendor/pdf-lib/pdf-lib.esm.min.mjs');
const { PDFDocument, PDFName, PDFArray, PDFDict, PDFStream, decodePDFRawStream } = lib;
const N = PDFName.of;

/** A one-page PDF with a highlight (with appearance), a raw highlight (none), a hidden one and a link. */
async function samplePdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText('Hello', { x: 50, y: 200, size: 20 });
  const ctx = doc.context;
  const ap = ctx.register(ctx.stream('/G0 gs 1 0.38 0 rg 0 0 100 20 re f', {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 20],
    Resources: { ExtGState: { G0: { BM: 'Multiply', ca: 0.4 } } },
  }));
  const quad = [50, 220, 150, 220, 50, 200, 150, 200];
  const annots = [
    { Subtype: 'Highlight', Rect: [50, 200, 150, 220], QuadPoints: quad, C: [1, 0.38, 0], F: 4, Contents: 'kept', AP: { N: ap } },
    { Subtype: 'Highlight', Rect: [50, 100, 150, 120], QuadPoints: [50, 120, 150, 120, 50, 100, 150, 100], C: [0.2, 0.8, 1], F: 4 },
    { Subtype: 'Highlight', Rect: [50, 50, 150, 70], QuadPoints: [50, 70, 150, 70, 50, 50, 150, 50], F: 2, AP: { N: ap } },
    { Subtype: 'Link', Rect: [10, 10, 40, 40], F: 4 },
  ].map(a => ctx.register(ctx.obj({ Type: 'Annot', ...a })));
  page.node.set(N('Annots'), ctx.obj(annots));
  return doc.save();
}

const text = s => new TextDecoder('latin1').decode(s instanceof lib.PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents());

async function exportSample(mode, paper = null) {
  const bytes = await samplePdf();
  const pdfDoc = { numPages: 1, getData: async () => bytes };
  const blob = await exportVectorPdf(pdfDoc, {
    mode, brightness: 100, contrast: 100, paper,
    decide: async () => ({ pageClass: 'normal', photos: [] }),
  });
  return PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
}

test('appearanceMatrix maps the (transformed) BBox onto the Rect, like PDF.js', () => {
  assert.deepEqual(appearanceMatrix([10, 20, 110, 70], [0, 0, 100, 50], [1, 0, 0, 1, 0, 0]), [1, 0, 0, 1, 10, 20]);
  assert.deepEqual(appearanceMatrix([0, 0, 50, 25], [0, 0, 100, 50], [1, 0, 0, 1, 0, 0]), [0.5, 0, 0, 0.5, 0, 0]);
  // A rotated appearance (Matrix 90°): its bounds are 50 × 100.
  assert.deepEqual(appearanceMatrix([0, 0, 50, 100], [0, 0, 100, 50], [0, 1, -1, 0, 0, 0]), [1, 0, 0, 1, 50, 0]);
  // Degenerate BBox: just moved to the Rect corner.
  assert.deepEqual(appearanceMatrix([5, 6, 7, 8], [0, 0, 0, 10], [1, 0, 0, 1, 0, 0]), [1, 0, 0, 1, 5, 6]);
});

for (const [mode, paper] of [['custom', { bg: '#1f2430', text: '#cfd6e0' }], ['smart-dark', null], ['sepia', { bg: '#f4ecd8', text: '#5b4636' }]]) {
  test(`${mode}: shown highlights are painted into the recoloured page, annotations kept`, async () => {
    const out = await exportSample(mode, paper);
    const page = out.getPages()[0];
    const ctx = out.context;
    const annots = ctx.lookup(page.node.get(N('Annots')), PDFArray).asArray().map(r => ctx.lookup(r, PDFDict));
    assert.equal(annots.length, 4, 'every annotation is kept');
    assert.equal(annots[0].get(N('Contents')).decodeText(), 'kept');

    // The page's /NivraPage is the original content plus the two shown highlights.
    const xobj = ctx.lookup(ctx.lookup(page.node.get(N('Resources')), PDFDict).get(N('XObject')), PDFDict);
    const src = ctx.lookup(xobj.get(N('NivraPage')), PDFStream);
    const body = text(src);
    assert.match(body, /^\/NivraOrig Do/);
    assert.match(body, /\/NivraA0 Do/, 'highlight with appearance');
    assert.match(body, /\/NivraH1 gs 0\.2 0\.8 1 rg 50 120 m 150 120 l 150 100 l 50 100 l h f/, 'highlight drawn from QuadPoints');
    assert.doesNotMatch(body, /NivraA2|NivraH2/, 'hidden highlight is not drawn');

    // Painted ones get an empty appearance; the hidden one and the link are untouched.
    const empty = ctx.lookup(ctx.lookup(annots[0].get(N('AP')), PDFDict).get(N('N')), PDFStream);
    assert.equal(text(empty), '');
    assert.ok(ctx.lookup(annots[1].get(N('AP')), PDFDict), 'raw highlight now has an (empty) appearance');
    assert.notEqual(annots[2].get(N('AP')).toString(), annots[0].get(N('AP')).toString());
    assert.equal(annots[3].get(N('AP')), undefined);

    // The highlight's own resources (its /Multiply state) are still reachable.
    const apRef = ctx.lookup(src.dict.get(N('Resources')), PDFDict).lookup(N('XObject'), PDFDict).get(N('NivraA0'));
    assert.match(text(ctx.lookup(apRef, PDFStream)), /\/G0 gs/);

    // Prints at actual size, not shrunk inside a white frame.
    const vp = out.catalog.lookup(N('ViewerPreferences'), PDFDict);
    assert.equal(vp.get(N('PrintScaling')).toString(), '/None');
  });
}

test('original mode returns the file unchanged (annotations untouched)', async () => {
  const bytes = await samplePdf();
  const blob = await exportVectorPdf({ numPages: 1, getData: async () => bytes }, { mode: 'original', brightness: 100, contrast: 100, paper: null });
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
});

// ── Printing on paper of another shape (transformations/print-paper.js) ──────
const { fitSheet, commonColour, localPaper } = await import('../transformations/print-paper.js');
const A4 = [595.28, 841.89];

test('localPaper: Letter where printers hold Letter, A4 elsewhere', () => {
  assert.deepEqual(localPaper('America/New_York'), [612, 792]);
  assert.deepEqual(localPaper('Europe/London'), A4);
  assert.deepEqual(localPaper('Asia/Calcutta'), A4);
});

test('fitSheet turns the sheet with the page and leaves pages of its own shape alone', () => {
  assert.equal(fitSheet(595, 842, A4), null);
  assert.equal(fitSheet(842, 1191, A4), null, 'A3 has the shape of A4');
  assert.ok(Math.abs(fitSheet(612, 792, A4).scale - 595.28 / 612) < 1e-9);
  const wide = fitSheet(960, 540, A4);
  assert.deepEqual([wide.width, wide.height], [841.89, 595.28]);
});

test('commonColour finds the background among a few other pixels', () => {
  assert.deepEqual(commonColour([0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 255]), [0, 0, 0]);
});

test('print copy: a Letter page fills an A4 sheet; the download keeps the page size', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]).drawText('Hello', { x: 50, y: 700 });
  doc.addPage([612, 792]);   // already dark: not recoloured, still laid out on the sheet
  const bytes = await doc.save();
  const run = async sheet => {
    const blob = await exportVectorPdf({ numPages: 2, getData: async () => bytes }, {
      mode: 'smart-dark', brightness: 100, contrast: 100, paper: null, sheet,
      decide: async (_, n) => ({ pageClass: n === 2 ? 'dark-bg' : 'normal', photos: [] }),
      edge: async (_, n) => (n === 2 ? [0.1, 0.1, 0.2] : [1, 1, 1]),
    });
    return PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≈ ${b}`);

  const print = await run(A4);
  for (const page of print.getPages()) {
    near(page.getWidth(), A4[0]);
    near(page.getHeight(), A4[1]);
  }
  const body = page => text(print.context.lookup(page.node.get(N('Contents')), PDFStream));
  const [first, second] = print.getPages();
  assert.match(body(first), /^q\n0\.97\d+ 0 0 0\.97\d+ 0 0 cm\nq 1 1 1 rg 0 -\d/, 'the ground starts below the page');
  assert.match(body(second), /q 0\.1 0\.1 0\.2 rg/, 'a dark page is carried on in its own colour');
  assert.doesNotMatch(body(second), /NivraInv/);

  assert.deepEqual((await run(null)).getPages()[0].getSize(), { width: 612, height: 792 });
});
