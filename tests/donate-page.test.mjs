import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const docs = f => readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
const html = docs('donate.html');

test('the UPI ID is the same in the text, the app link and the QR code', () => {
  const id = html.match(/<code id="upi-id">([^<]+)<\/code>/)[1];
  assert.match(id, /^[\w.-]+@[a-z]+$/);
  const link = html.match(/href="(upi:[^"]+)"/)[1];
  const params = new URL(link.replaceAll('&amp;', '&')).searchParams;
  assert.equal(params.get('pa'), id);
  assert.equal(params.get('cu'), 'INR');
  assert.equal(params.get('am'), null, 'the donor chooses the amount');
  assert.ok(html.includes('src="upi-qr.svg"'));
  assert.equal(docs('upi-qr.svg').match(/<desc>([^<]+)<\/desc>/)[1], link);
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
