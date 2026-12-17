import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.chrome = {
  storage: {
    local: {
      get: async key => (key in store ? { [key]: store[key] } : {}),
      set: async obj => { Object.assign(store, JSON.parse(JSON.stringify(obj))); },
    },
  },
};

const recent = await import('../settings/recent.js');
const FP = 'a'.repeat(32);

test('newest first, an existing file moves to the top', async () => {
  await recent.clearRecent();
  await recent.addRecent({ name: 'a.pdf', url: 'https://example.com/a.pdf' });
  await recent.addRecent({ name: 'b.pdf', url: 'file:///C:/docs/b.pdf' });
  await recent.addRecent({ name: 'a.pdf', url: 'https://example.com/a.pdf' });
  const list = await recent.getRecent();
  assert.deepEqual(list.map(e => e.name), ['a.pdf', 'b.pdf']);
  assert.ok(list[0].time > 0);
});

test('picked files have no address and are told apart by document ID', async () => {
  await recent.clearRecent();
  await recent.addRecent({ name: 'notes.pdf', url: '', fingerprint: FP });
  await recent.addRecent({ name: 'notes.pdf', url: '', fingerprint: 'b'.repeat(32) });
  await recent.addRecent({ name: 'notes.pdf', url: '', fingerprint: FP });
  const list = await recent.getRecent();
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'local:' + FP);
  assert.equal(list[0].url, '');
});

test('addresses that cannot be reopened are dropped', async () => {
  await recent.clearRecent();
  await recent.addRecent({ name: '', url: 'javascript:alert(1)' });
  await recent.addRecent({ name: '', url: 'blob:https://x/1' });
  assert.deepEqual(await recent.getRecent(), []);
  await recent.addRecent({ name: 'x.pdf', url: 'data:application/pdf,1' });
  const [e] = await recent.getRecent();
  assert.equal(e.url, '');
});

test('list is capped and items can be removed', async () => {
  await recent.clearRecent();
  for (let i = 0; i < recent.MAX_RECENT + 3; i++) {
    await recent.addRecent({ name: `f${i}.pdf`, url: `https://example.com/f${i}.pdf` });
  }
  let list = await recent.getRecent();
  assert.equal(list.length, recent.MAX_RECENT);
  assert.equal(list[0].name, `f${recent.MAX_RECENT + 2}.pdf`);
  await recent.removeRecent(list[0].id);
  list = await recent.getRecent();
  assert.equal(list.length, recent.MAX_RECENT - 1);
});

test('stored junk is ignored', async () => {
  store.nivraRecent = [null, 5, { name: 7 }, { name: 'ok.pdf', url: 'https://e.com/ok.pdf', fingerprint: '<x>' }];
  const list = await recent.getRecent();
  assert.equal(list.length, 1);
  assert.equal(list[0].fingerprint, '');
  store.nivraRecent = 'nope';
  assert.deepEqual(await recent.getRecent(), []);
});
