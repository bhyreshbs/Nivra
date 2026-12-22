import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

// The travelling tiles of the site: docs/nav.js (menu) and docs/toc.js (contents).
const read = p => readFileSync(new URL(`../docs/${p}`, import.meta.url), 'utf8');

function link(href, current) {
  const attrs = { href, ...(current && { 'aria-current': 'page' }) };
  return {
    attrs, href: 'file:///site/' + href, target: '',
    getAttribute: n => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = v; }, removeAttribute: n => { delete attrs[n]; },
    closest() { return this; },
  };
}
function menu({ reduced = false } = {}) {
  const links = [link('welcome.html', true), link('update.html'), link('donate.html')];
  const on = {}, win = {}, timers = [], location = { href: '' };
  let glides = 0;
  const current = () => links.find(l => 'aria-current' in l.attrs) ?? null;
  const box = { querySelector: s => s.includes('aria-current') ? current() : links.find(l => s.includes(`"${l.attrs.href}"`)) ?? null };
  vm.runInNewContext(read('nav.js'), {
    document: { querySelector: () => box, addEventListener: (n, f) => { on[n] = f; }, createElement: () => ({}), head: { appendChild() {} } },
    window: { addEventListener: (n, f) => { win[n] = f; } }, location,
    nvGlide: () => () => { glides++; }, matchMedia: () => ({ matches: reduced }), setTimeout: f => timers.push(f),
  });
  const click = (target, more = {}) => {
    let stopped = false;
    on.click({ target, button: 0, preventDefault() { stopped = true; }, ...more });
    return stopped;
  };
  return { links, current, click, timers, location, win, glides: () => glides };
}

test('the menu tile leaves for the clicked page before the page changes', () => {
  const m = menu();
  assert.equal(m.click(m.links[1]), true);
  assert.equal(m.current(), m.links[1]);
  assert.equal(m.glides(), 1);
  assert.equal(m.location.href, '', 'not yet');
  m.timers[0]();
  assert.equal(m.location.href, 'file:///site/update.html');
  m.win.pageshow({ persisted: true });
  assert.equal(m.current(), m.links[0], 'Back shows this page as current again');
});

test('a page outside the menu takes the tile away', () => {
  const m = menu();
  assert.equal(m.click(link('terms.html')), true);
  assert.equal(m.current(), null);
});

test('new tabs, outside links, the page itself and reduced motion are left alone', () => {
  const m = menu();
  assert.equal(m.click(m.links[1], { ctrlKey: true }), false);
  assert.equal(m.click(m.links[1], { button: 1 }), false);
  assert.equal(m.click(m.links[0]), false);
  assert.equal(m.click(link('https://example.com/a.html')), false);
  assert.equal(menu({ reduced: true }).click(link('update.html')), false);
  assert.equal(m.current(), m.links[0]);
});

test('the contents tile follows reading from the first section to the last', () => {
  const tops = [100, 900, 900, 1500], win = {}, made = [];
  const parts = tops.map((t, i) => ({ id: 's' + i, getAttribute: () => 'Part ' + i, getBoundingClientRect: () => ({ top: t - ctx.scrollY }) }));
  const boxOn = {};
  const box = { appendChild: a => made.push(a), addEventListener: (n, f) => { boxOn[n] = f; }, contains: () => false };
  const ctx = {
    scrollY: 0, innerHeight: 800, Array, Infinity,
    document: { getElementById: () => box, querySelectorAll: () => parts, createElement: () => link(''), documentElement: { scrollHeight: 2000 } },
    nvGlide: () => () => {}, addEventListener: (n, f) => { win[n] = f; }, requestAnimationFrame: f => f(),
  };
  vm.runInNewContext(read('toc.js'), ctx);
  const at = () => made.findIndex(a => 'aria-current' in a.attrs);
  const scroll = y => { ctx.scrollY = y; win.scroll(); return at(); };
  assert.equal(at(), 0);
  assert.equal(scroll(600), 1, 'of two side by side, the left one');
  assert.equal(scroll(1200), 3);
  boxOn.click({ target: made[2] });
  assert.equal(scroll(700), 2, 'a chosen section stays marked while the page scrolls to it');
  win.wheel({ target: {} });
  assert.equal(scroll(0), 0);
});

test('every page with a menu loads the tile script before the menu script', () => {
  for (const f of ['welcome', 'update', 'privacy', 'donate', 'about', 'contact', 'pricing', 'terms', 'refunds']) {
    assert.match(read(f + '.html'), /<\/nav>\s*<script src="glide\.js"><\/script>\s*<script src="nav\.js"><\/script>/, f);
  }
});

test('every page has the tab icon, and pages never fade in from nothing', () => {
  for (const f of readdirSync(new URL('../docs/', import.meta.url)).filter(f => f.endsWith('.html'))) {
    const icons = [...read(f).matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(icons.length, 2, f);
    for (const i of icons) assert.ok(existsSync(new URL('../docs/' + i, import.meta.url)), i);
  }
  assert.doesNotMatch(read('nivra.css'), /@keyframes/);
  assert.match(read('nivra.css'), /@view-transition/);
});
