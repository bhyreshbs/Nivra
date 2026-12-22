import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Welcome, What's new, Privacy and Donate share one navbar: same four links, the current page marked.
const PAGES = { 'welcome.html': 'Welcome', 'update.html': "What's new", 'privacy.html': 'Privacy', 'donate.html': 'Donate' };
const links = file => {
  const html = readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8');
  const nav = html.match(/<div class="nav-links">([\s\S]*?)<\/div>/)[1];
  return [...nav.matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)]
    .map(m => ({ href: m[1], current: !!m[2], text: m[3] }));
};

for (const [file, label] of Object.entries(PAGES)) {
  test(`${file} navbar has all four links with itself marked current`, () => {
    const l = links(file);
    assert.deepEqual(l.map(x => x.href), Object.keys(PAGES));
    assert.deepEqual(l.map(x => x.text), Object.values(PAGES));
    assert.deepEqual(l.filter(x => x.current).map(x => x.text), [label]);
  });
}

test('every page has the same footer, and its links exist', () => {
  const read = f => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
  const footer = f => read(f).match(/<footer>[\s\S]*?<\/footer>/)[0];
  const policies = ['about', 'contact', 'pricing', 'terms', 'refunds'].map(n => n + '.html');
  const first = footer('welcome.html');
  for (const f of [...Object.keys(PAGES), 'goodbye.html', ...policies]) assert.equal(footer(f), first, f);
  for (const f of policies) {
    assert.ok(first.includes(`href="${f}"`), f);
    assert.deepEqual(links(f).map(x => x.text), Object.values(PAGES), f);
  }
  const rule = 'Donations are not refundable, except for duplicate or wrong payments reported within 7 days.';
  for (const f of ['terms.html', 'refunds.html']) assert.ok(read(f).includes(rule), f);
});
