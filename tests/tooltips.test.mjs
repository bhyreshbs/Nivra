import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// viewer/ is CommonJS to Node; load a copy as an ES module.
const dir = mkdtempSync(join(tmpdir(), 'nivra-tips-'));
writeFileSync(join(dir, 'package.json'), '{ "type": "module" }');
copyFileSync(fileURLToPath(new URL('../viewer/tooltips.js', import.meta.url)), join(dir, 'tooltips.js'));
const { splitTip } = await import(pathToFileURL(join(dir, 'tooltips.js')).href);

test('a title splits into the feature name and its shortcut', () => {
  assert.deepEqual(splitTip('Print (Ctrl+P)'), { label: 'Print', key: 'Ctrl+P' });
  assert.deepEqual(splitTip('Read aloud (A)'), { label: 'Read aloud', key: 'A' });
  assert.deepEqual(splitTip('Zoom in (Ctrl++)'), { label: 'Zoom in', key: 'Ctrl++' });
  assert.deepEqual(splitTip('Document properties'), { label: 'Document properties', key: '' });
  assert.deepEqual(splitTip(''), { label: '', key: '' });
});

test('Ctrl shows as ⌘ on a Mac', () => {
  assert.deepEqual(splitTip('Search (Ctrl+F)', true), { label: 'Search', key: '⌘F' });
  assert.deepEqual(splitTip('Zoom in (Ctrl++)', true), { label: 'Zoom in', key: '⌘+' });
});

test('long bracketed text stays in the label', () => {
  assert.equal(splitTip('Exporting (page 3 of 120, please wait)').key, '');
});
