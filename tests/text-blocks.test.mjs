import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// viewer/ is CommonJS to Node (root package.json), so load a copy from an ES-module folder.
const dir = mkdtempSync(join(tmpdir(), 'nivra-tb-'));
writeFileSync(join(dir, 'package.json'), '{ "type": "module" }');
writeFileSync(join(dir, 'text-blocks.js'),
  readFileSync(new URL('../viewer/text-blocks.js', import.meta.url), 'utf8'));
const {
  itemBox, buildLines, buildParagraphs, pageBlocks, splitSentences, linesInRange, unionBox,
} = await import(pathToFileURL(join(dir, 'text-blocks.js')).href);
rmSync(dir, { recursive: true, force: true });

/** A text item like getTextContent() gives: font size h at (x, y), width w. */
const it = (str, x, y, w, h = 10, hasEOL = false) =>
  ({ str, transform: [h, 0, 0, h, x, y], width: w, height: h, hasEOL });

test('itemBox: upright text has a box, rotated or empty items do not', () => {
  const box = itemBox(it('Hi', 10, 100, 12));
  assert.equal(box.x1, 10);
  assert.equal(box.x2, 22);
  assert.ok(box.y1 < 100 && box.y2 > 100);
  assert.equal(itemBox({ str: 'x', transform: [0, 10, -10, 0, 5, 5], width: 5 }), null);
  assert.equal(itemBox({ str: 'x' }), null);
  assert.equal(itemBox(null), null);
});

test('buildLines joins pieces on one baseline and breaks on a new one', () => {
  const lines = buildLines([
    it('Hello', 10, 700, 25), it(' ', 35, 700, 3), it('world', 38, 700, 25, 10, true),
    it('Second line', 10, 686, 55),
  ]);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'Hello world');
  assert.equal(lines[1].text, 'Second line');
});

test('buildLines adds a space across a visible gap and skips markers', () => {
  const lines = buildLines([it('A', 10, 700, 6), { type: 'beginMarkedContent' }, it('B', 20, 700, 6)]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'A B');
});

test('buildLines splits two columns on the same baseline', () => {
  const lines = buildLines([it('Left column text', 10, 700, 80), it('Right column', 300, 700, 60)]);
  assert.equal(lines.length, 2);
});

test('buildParagraphs groups close lines and splits at a wide gap', () => {
  const lines = buildLines([
    it('The first paragraph has a line', 10, 700, 200, 10, true),
    it('and another line of it.', 10, 688, 120, 10, true),
    it('A second paragraph starts', 10, 650, 200, 10, true),
    it('after a gap.', 10, 638, 60),
  ]);
  const paras = buildParagraphs(lines);
  assert.equal(paras.length, 2);
  assert.equal(paras[0].text, 'The first paragraph has a line and another line of it.');
  assert.equal(paras[1].lines.length, 2);
});

test('buildParagraphs splits after a short line that ends a sentence', () => {
  const lines = buildLines([
    it('A full width line of text that goes on', 10, 700, 200, 10, true),
    it('Short end.', 10, 688, 50, 10, true),
    it('Next paragraph with no extra space', 10, 676, 200),
  ]);
  assert.equal(buildParagraphs(lines).length, 2);
});

test('buildParagraphs keeps a heading apart from body text', () => {
  const lines = buildLines([
    it('Heading', 10, 720, 80, 18, true),
    it('Body text under the heading', 10, 700, 150, 10, true),
  ]);
  assert.equal(buildParagraphs(lines).length, 2);
});

test('buildParagraphs puts a word split by a hyphen back together', () => {
  const lines = buildLines([
    it('This is an exam-', 10, 700, 200, 10, true),
    it('ple of joining.', 10, 688, 80),
  ]);
  const [p] = buildParagraphs(lines);
  assert.equal(p.text, 'This is an example of joining.');
  assert.deepEqual(p.ranges, [[0, 15], [15, 30]]);
  assert.equal(p.text.slice(...p.ranges[1]), 'ple of joining.');
});

test('pageBlocks marks each line with its paragraph', () => {
  const { lines, paragraphs } = pageBlocks({ items: [
    it('One.', 10, 700, 20, 10, true),
    it('Two', 10, 660, 20),
  ] });
  assert.equal(paragraphs.length, 2);
  assert.deepEqual(lines.map(l => [l.para, l.index]), [[0, 0], [1, 0]]);
  assert.deepEqual(pageBlocks(null), { lines: [], paragraphs: [] });
});

test('splitSentences gives trimmed ranges of the text', () => {
  const text = 'First one. Second one?  Third!';
  const s = splitSentences(text);
  assert.deepEqual(s.map(x => x.text), ['First one.', 'Second one?', 'Third!']);
  for (const x of s) assert.equal(text.slice(x.start, x.end), x.text);
});

test('splitSentences cuts long sentences into short pieces', () => {
  const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ') + '.';
  const s = splitSentences(text, 80);
  assert.ok(s.length > 1);
  for (const x of s) {
    assert.ok(x.text.length <= 80);
    assert.equal(text.slice(x.start, x.end), x.text);
  }
  assert.deepEqual(splitSentences(''), []);
});

test('linesInRange and unionBox', () => {
  const para = { ranges: [[0, 10], [11, 20], [21, 30]] };
  assert.deepEqual(linesInRange(para, 5, 15), [0, 1]);
  assert.deepEqual(linesInRange(para, 21, 25), [2]);
  assert.deepEqual(unionBox([{ x1: 1, x2: 5, y1: 2, y2: 4 }, { x1: 0, x2: 3, y1: 3, y2: 9 }]),
    { x1: 0, x2: 5, y1: 2, y2: 9 });
  assert.equal(unionBox([]), null);
});
