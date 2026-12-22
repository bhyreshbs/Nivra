import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'nivra-glider-'));
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
copyFileSync(fileURLToPath(new URL('../viewer/glider.js', import.meta.url)), join(dir, 'glider.js'));
const { addGlider, moveGlider } = await import(pathToFileURL(join(dir, 'glider.js')).href);

// Records every value given to style.transition: 'none' means a jump.
const fake = () => {
  const jumps = [];
  const style = { set transition(v) { jumps.push(v); } };
  return { style, jumps, dataset: { at: '' }, offsetWidth: 0, setAttribute() {} };
};
const A = { x: 0, y: 0, w: 50, h: 20 }, B = { x: 60, y: 0, w: 70, h: 20 };

test('the first placement jumps, later ones travel', () => {
  const el = fake();
  moveGlider(el, A);
  assert.deepEqual(el.jumps, ['none', '']);
  moveGlider(el, B);
  assert.deepEqual(el.jumps, ['none', '']);
  assert.equal(el.style.transform, 'translate(60px, 0px)');
  assert.equal(el.style.width, '70px');
});

test('a resize during a move to the same place does not cut it short', () => {
  const el = fake();
  moveGlider(el, A);
  moveGlider(el, B);
  moveGlider(el, B, false);
  assert.deepEqual(el.jumps, ['none', '']);
});

test('nothing selected hides it, and it comes back in place', () => {
  const el = fake();
  moveGlider(el, A);
  moveGlider(el, null);
  assert.equal(el.dataset.at, '');
  moveGlider(el, B);
  assert.deepEqual(el.jumps, ['none', '', 'none', '']);
});

test('addGlider follows the selected child, and waits while its group is not shown', () => {
  const el = fake();
  let mutated, resized;
  globalThis.document = { createElement: () => el };
  globalThis.MutationObserver = class { constructor(f) { mutated = f; } observe() {} };
  globalThis.ResizeObserver = class { constructor(f) { resized = f; } observe() {} };
  let active = { offsetLeft: 10, offsetTop: 5, offsetWidth: 40, offsetHeight: 20 };
  const box = { offsetWidth: 0, append() {}, querySelector: () => active };
  addGlider(box, '.active', { gap: 3 });
  mutated();
  assert.equal(el.dataset.at, '');
  box.offsetWidth = 200;
  resized();
  assert.equal(el.dataset.at, '7 2 46 26');
  active = null;
  mutated();
  assert.equal(el.dataset.at, '');
});
