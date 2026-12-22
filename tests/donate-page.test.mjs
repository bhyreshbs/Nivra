import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Runs the script of docs/donate.html against a stub page.
const html = readFileSync(new URL('../docs/donate.html', import.meta.url), 'utf8');
const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('BUTTON_ID'));

function el(attrs = {}) {
  return {
    attrs: { ...attrs }, on: {}, children: [], hidden: false, value: '', className: '', _text: '',
    get textContent() { return this._text; },
    set textContent(t) { this._text = t; this.children = []; },
    get childElementCount() { return this.children.length; },
    getAttribute(n) { return this.attrs[n]; },
    setAttribute(n, v) { this.attrs[n] = v; },
    addEventListener(n, f) { this.on[n] = f; },
    appendChild(c) { this.children.push(c); },
    closest() { return this; },
  };
}
function page({ id = 'pl_Test123', search = '' } = {}) {
  const els = {}, timers = new Map();
  let next = 1;
  const get = i => els[i] || (els[i] = el());
  const tiles = [...html.matchAll(/data-amount="(\d+)"/g)].map(m => el({ 'data-amount': m[1], 'aria-pressed': 'false' }));
  get('amounts').querySelectorAll = () => tiles;
  get('give').hidden = true;
  vm.runInNewContext(source.replace(/var BUTTON_ID = '[^']*';/, `var BUTTON_ID = '${id}';`), {
    document: { getElementById: get, createElement: () => el() }, location: { search }, URLSearchParams,
    nvGlide: () => () => {}, setTimeout: f => { timers.set(next, f); return next++; }, clearTimeout: t => timers.delete(t),
  });
  const flush = () => { const f = [...timers.values()]; timers.clear(); f.forEach(x => x()); };
  return {
    els, tiles, flush,
    pick: i => els.amounts.on.click({ target: tiles[i] }),
    type: t => { els.own.value = t; els.own.on.input(); },
    script: () => els.pay?.children[0]?.children[0],
  };
}

test('without a button ID the page says donations are not open and loads nothing', () => {
  for (const id of ['', 'rzp_live_x', 'pl_"><script>']) {
    const p = page({ id });
    assert.equal(p.els.give.hidden, true);
    assert.equal(p.els.closed, undefined, 'the notice is left showing');
    assert.equal(p.els.pay, undefined);
  }
});

test('nothing comes from Razorpay until an amount is chosen', () => {
  assert.doesNotMatch(html, /<script[^>]+razorpay/);
  assert.equal(page().script(), undefined);
});

test('an amount puts up the Razorpay button with that amount filled in', () => {
  const p = page();
  p.pick(1);
  const s = p.script();
  assert.equal(s.src, 'https://checkout.razorpay.com/v1/payment-button.js');
  assert.equal(s.attrs['data-payment_button_id'], 'pl_Test123');
  assert.equal(s.attrs['data-prefill.amount.amount'], '250');
  assert.deepEqual(p.tiles.map(t => t.attrs['aria-pressed']), ['false', 'true', 'false', 'false']);
  p.pick(2);
  assert.equal(p.els.pay.children.length, 1, 'the old button is gone');
  assert.equal(p.script().attrs['data-prefill.amount.amount'], '500');
});

test('any typed amount works, and the last one typed wins', () => {
  const p = page();
  p.pick(0);
  p.type('7');
  assert.equal(p.script(), undefined, 'the ₹100 button is taken down at once');
  p.type('7,350');
  p.flush();
  assert.equal(p.script().attrs['data-prefill.amount.amount'], '7350');
  assert.ok(p.tiles.every(t => t.attrs['aria-pressed'] === 'false'));
});

test('an amount that cannot be paid is explained and puts up no button', () => {
  for (const bad of ['0', '-5', '12.50', 'abc', '500001']) {
    const p = page();
    p.type(bad);
    p.flush();
    assert.equal(p.script(), undefined, bad);
    assert.match(p.els['give-status'].textContent, /whole amount/, bad);
  }
});

test('a blocked Razorpay script is reported and the same amount can be tried again', () => {
  const p = page();
  p.pick(0);
  p.script().onerror();
  assert.match(p.els['give-status'].textContent, /did not load/);
  p.pick(0);
  assert.equal(p.script().attrs['data-prefill.amount.amount'], '100');
});

test('the return address says thank you', () => {
  assert.equal(page({ id: '', search: '?thanks=1' }).els.title.textContent, 'Thank you');
});

test('no Razorpay key or secret is in the page', () => {
  assert.doesNotMatch(html, /rzp_(live|test)_|key_secret/);
});

test("the popup links to the donate page on the site the extension uses", () => {
  const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  const site = read("background/sw.js").match(/SITE_URL = '([^']+)'/)[1];
  assert.ok(read("popup/popup.html").includes(`href="${site}donate.html"`));
});
