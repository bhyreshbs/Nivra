import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareVersions, findNewerVersion, CHECK_EVERY_MS } from '../settings/update-check.js';

const mem = () => { const d = {}; return { get: async k => ({ [k]: d[k] }), set: async o => Object.assign(d, o) }; };
const ok = v => async () => ({ ok: true, json: async () => ({ version: v }) });

test('compareVersions orders x.y.z and rejects junk', () => {
  assert.equal(compareVersions('1.7.10', '1.7.9'), 1);
  assert.equal(compareVersions('1.7.3', '1.7.3'), 0);
  assert.equal(compareVersions('1.6.9', '1.7.0'), -1);
  assert.equal(compareVersions('1.7', '1.7.0'), null);
  assert.equal(compareVersions('<b>', '1.7.0'), null);
});

test('reports a newer version, nothing for same/older/bad data/offline', async () => {
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: ok('1.7.4') }), '1.7.4');
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: ok('1.7.3') }), null);
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: ok('1.7.2') }), null);
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: ok('evil<script>') }), null);
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: async () => { throw new Error('offline'); } }), null);
  assert.equal(await findNewerVersion({ current: '1.7.3', storage: mem(), fetchFn: async () => ({ ok: false }) }), null);
});

test('caches the answer for 6 hours', async () => {
  const storage = mem(); let calls = 0;
  const fetchFn = async () => { calls++; return ok('1.8.0')(); };
  await findNewerVersion({ current: '1.7.3', storage, fetchFn, now: 1000 });
  await findNewerVersion({ current: '1.7.3', storage, fetchFn, now: 2000 });
  assert.equal(calls, 1);
  await findNewerVersion({ current: '1.7.3', storage, fetchFn, now: 1000 + CHECK_EVERY_MS + 1 });
  assert.equal(calls, 2);
});

test('docs/version.json is valid and never ahead of the shipped version', () => {
  const published = JSON.parse(readFileSync(new URL('../docs/version.json', import.meta.url), 'utf8')).version;
  const current = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8')).version;
  const cmp = compareVersions(published, current);
  assert.ok(cmp !== null && cmp <= 0, `version.json ${published} vs manifest ${current}`);
});
