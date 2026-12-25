import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../docs/donate.html', import.meta.url), 'utf8');

test('the page says donations are not open yet', () => {
  assert.match(html, /<h2>Donations are not open yet<\/h2>/);
});

test('the page loads nothing from another site and has no form', () => {
  assert.doesNotMatch(html, /<(?:script|link|img|iframe)[^>]+(?:src|href)="(?:https?:)?\/\//);
  assert.doesNotMatch(html, /<(?:form|input|iframe)\b/);
});

test("the popup links to the donate page on the site the extension uses", () => {
  const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  const site = read("background/sw.js").match(/SITE_URL = '([^']+)'/)[1];
  assert.ok(read("popup/popup.html").includes(`href="${site}donate.html"`));
});
