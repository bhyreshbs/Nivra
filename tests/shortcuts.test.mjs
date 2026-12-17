import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHORTCUT_GROUPS, keyLabel } from '../shared/shortcuts.js';

test('Mod shows as Ctrl, or ⌘ on a Mac', () => {
  assert.equal(keyLabel('Mod+F', false), 'Ctrl+F');
  assert.equal(keyLabel('Mod+F', true), '⌘F');
  assert.equal(keyLabel('Mod+ +', false), 'Ctrl++');
  assert.equal(keyLabel('D', true), 'D');
});

test('the list names the toggle and overlay keys the viewer handles', () => {
  const keys = SHORTCUT_GROUPS.flatMap(g => g.items.flatMap(i => i.keys));
  const viewer = readFileSync(new URL('../viewer/viewer.js', import.meta.url), 'utf8');
  for (const k of ['D', 'R', '?', 'Mod+F', 'Mod+B', 'Mod+P', 'Mod+0', 'Esc']) assert.ok(keys.includes(k), k);
  assert.match(viewer, /e\.key === 'd' \|\| e\.key === 'D'/);
  assert.match(viewer, /e\.key === '\?'/);
});

test('the read-aloud and presentation keys in the list are handled by the viewer', () => {
  const keys = SHORTCUT_GROUPS.flatMap(g => g.items.flatMap(i => i.keys));
  const viewer = readFileSync(new URL('../viewer/viewer.js', import.meta.url), 'utf8');
  assert.ok(!keys.includes('L'), 'focus aids were removed');
  for (const k of ['A', 'F']) {
    assert.ok(keys.includes(k), k);
    assert.match(viewer, new RegExp(`e\\.key === '${k.toLowerCase()}' \\|\\| e\\.key === '${k}'`), k);
  }
  const presentation = readFileSync(new URL('../viewer/presentation.js', import.meta.url), 'utf8');
  for (const k of ['ArrowRight', 'ArrowLeft', 'Escape']) assert.ok(presentation.includes(`'${k}'`), k);
});
