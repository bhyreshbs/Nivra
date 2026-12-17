import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal in-memory chrome.storage.local
const store = {};
globalThis.chrome = {
  storage: {
    local: {
      get: async key => (key in store ? { [key]: store[key] } : {}),
      set: async obj => { Object.assign(store, JSON.parse(JSON.stringify(obj))); },
    },
  },
};

const prefs = await import('../settings/preferences.js');

test('loadPrefs returns defaults when nothing is stored', async () => {
  assert.deepEqual(await prefs.loadPrefs(), { ...prefs.DEFAULT_PREFS });
});

test('default zoom is fit page', () => {
  assert.equal(prefs.DEFAULT_PREFS.scale, 'page-fit');
});

test('loadPrefs rejects invalid stored values', async () => {
  store.nivraPrefs = { mode: 'evil', brightness: 9999, contrast: 'x', scale: 'url(javascript:1)', sidebar: 'yes' };
  const p = await prefs.loadPrefs();
  assert.equal(p.mode, 'smart-dark');
  assert.equal(p.brightness, 150);
  assert.equal(p.contrast, 100);
  assert.equal(p.scale, 'page-fit');
  assert.equal(p.sidebar, true);
});

test('site appearance round-trips and can be forgotten', async () => {
  await prefs.setSiteAppearance('example.com', { mode: 'grayscale', brightness: 80, contrast: 120 });
  assert.deepEqual(await prefs.getSiteAppearance('example.com'),
    { mode: 'grayscale', brightness: 80, contrast: 120 });
  assert.equal(await prefs.getSiteAppearance('other.org'), null);
  await prefs.setSiteAppearance('example.com', null);
  assert.equal(await prefs.getSiteAppearance('example.com'), null);
});

test('site names like __proto__ are not special', async () => {
  assert.equal(await prefs.getSiteAppearance('__proto__'), null);
  assert.equal(await prefs.getSiteAppearance('constructor'), null);
});

test('site list is capped at 200 hosts, oldest dropped', async () => {
  for (let i = 0; i < 205; i++) {
    await prefs.setSiteAppearance(`h${i}.test`, { mode: 'original', brightness: 100, contrast: 100 });
  }
  assert.equal(Object.keys(store.nivraSites).length, 200);
  assert.equal(await prefs.getSiteAppearance('h0.test'), null);
  assert.ok(await prefs.getSiteAppearance('h204.test'));
});

test('every profile uses a valid mode and in-range sliders', () => {
  for (const p of Object.values(prefs.PROFILES)) {
    assert.ok(['smart-dark', 'original', 'true-invert', 'grayscale', 'high-contrast', 'sepia', 'custom'].includes(p.mode));
    assert.ok(p.brightness >= 50 && p.brightness <= 150);
    assert.ok(p.contrast >= 50 && p.contrast <= 150);
  }
});

// ─── Reading position ─────────────────────────────────────────────────────────
const FP = '0123456789abcdef0123456789abcdef';

test('reading position round-trips and can be forgotten', async () => {
  assert.equal(await prefs.getReadingPosition(FP), null);
  await prefs.setReadingPosition(FP, { page: 12, left: 0, top: 540.6 });
  assert.deepEqual(await prefs.getReadingPosition(FP), { page: 12, left: 0, top: 541 });
  await prefs.setReadingPosition(FP, null);
  assert.equal(await prefs.getReadingPosition(FP), null);
});

test('reading position ignores keys that are not PDF fingerprints', async () => {
  await prefs.setReadingPosition('__proto__', { page: 3 });
  await prefs.setReadingPosition('https://example.com/a.pdf', { page: 3 });
  assert.equal(await prefs.getReadingPosition('__proto__'), null);
  assert.equal(await prefs.getReadingPosition('constructor'), null);
  assert.deepEqual(Object.keys(store.nivraPositions || {}), []);
});

test('reading position rejects bad stored values', async () => {
  store.nivraPositions = { [FP]: { page: 'x' } };
  assert.equal(await prefs.getReadingPosition(FP), null);
  store.nivraPositions = { [FP]: { page: 0 } };
  assert.equal(await prefs.getReadingPosition(FP), null);
  store.nivraPositions = { [FP]: { page: 4, left: 'a', top: null } };
  assert.deepEqual(await prefs.getReadingPosition(FP), { page: 4, left: null, top: null });
  delete store.nivraPositions;
});

test('reading positions are capped at 300 documents, oldest dropped', async () => {
  const fp = i => i.toString(16).padStart(32, '0');
  for (let i = 0; i < 305; i++) await prefs.setReadingPosition(fp(i), { page: 2, left: 0, top: 0 });
  assert.equal(Object.keys(store.nivraPositions).length, 300);
  assert.equal(await prefs.getReadingPosition(fp(0)), null);
  assert.ok(await prefs.getReadingPosition(fp(304)));
});

// ─── Sepia / Custom colours ───────────────────────────────────────────────────
const paper = await import('../transformations/paper.js');

test('sepia and custom are valid modes; custom colours are kept as lowercase hex', async () => {
  store.nivraPrefs = { mode: 'custom', customBg: '#1A2B3C', customText: '#FFeeDD' };
  const p = await prefs.loadPrefs();
  assert.equal(p.mode, 'custom');
  assert.equal(p.customBg, '#1a2b3c');
  assert.equal(p.customText, '#ffeedd');
  store.nivraPrefs = { mode: 'sepia' };
  assert.equal((await prefs.loadPrefs()).mode, 'sepia');
});

test('custom colours reject anything that is not a 6-digit hex colour', async () => {
  for (const bad of ['red', '#fff', 'url(#x)', '#12345g', '#1234567', 42, null, '#123456;']) {
    store.nivraPrefs = { customBg: bad, customText: bad };
    const p = await prefs.loadPrefs();
    assert.equal(p.customBg, prefs.DEFAULT_PREFS.customBg, String(bad));
    assert.equal(p.customText, prefs.DEFAULT_PREFS.customText, String(bad));
  }
});

test('a pinned site keeps its own custom colours, and only valid ones', async () => {
  await prefs.setSiteAppearance('night.example', {
    mode: 'custom', brightness: 90, contrast: 100, customBg: '#000000', customText: '#FFB000',
  });
  assert.deepEqual(await prefs.getSiteAppearance('night.example'), {
    mode: 'custom', brightness: 90, contrast: 100, customBg: '#000000', customText: '#ffb000',
  });
  await prefs.setSiteAppearance('bad.example', { mode: 'custom', customBg: 'javascript:1' });
  assert.equal('customBg' in await prefs.getSiteAppearance('bad.example'), false);
});

test('paper filter maps white to the background and black to the text colour', () => {
  const apply = (bg, text, rgb) => {
    const { hueRotate, funcs } = paper.paperTransfer(bg, text);
    return { hueRotate, out: rgb.map((v, i) => Math.round((funcs[i].intercept + funcs[i].slope * v) * 255)) };
  };
  const hex = h => paper.hexToRgb(h).map(v => Math.round(v * 255));
  // Sepia: light paper, no hue flip
  assert.deepEqual(apply(paper.SEPIA.bg, paper.SEPIA.text, [1, 1, 1]), { hueRotate: 0, out: hex(paper.SEPIA.bg) });
  assert.deepEqual(apply(paper.SEPIA.bg, paper.SEPIA.text, [0, 0, 0]).out, hex(paper.SEPIA.text));
  // A dark paper flips luminance, so hues are rotated back first (as in Smart Dark)
  assert.equal(apply('#000000', '#ffb000', [1, 1, 1]).hueRotate, 180);
  assert.deepEqual(apply('#000000', '#ffb000', [1, 1, 1]).out, [0, 0, 0]);
  assert.deepEqual(apply('#000000', '#ffb000', [0, 0, 0]).out, [255, 176, 0]);
});

test('every custom preset is a valid, readable colour pair', () => {
  for (const p of paper.CUSTOM_PRESETS) {
    assert.equal(paper.cleanHex(p.bg, null), p.bg);
    assert.equal(paper.cleanHex(p.text, null), p.text);
    assert.notEqual(p.bg, p.text);
  }
  assert.deepEqual({ ...paper.DEFAULT_CUSTOM },
    { bg: paper.CUSTOM_PRESETS[0].bg, text: paper.CUSTOM_PRESETS[0].text });
});

test('schedule settings are sanitized', async () => {
  store.nivraPrefs = { schedule: 'time', scheduleDay: 'sepia-ish', scheduleNight: 'focus', dayStart: -5, nightStart: 99999 };
  let p = await prefs.loadPrefs();
  assert.equal(p.schedule, 'time');
  assert.equal(p.scheduleDay, 'reading');
  assert.equal(p.scheduleNight, 'focus');
  assert.equal(p.dayStart, 0);
  assert.equal(p.nightStart, 1439);
  store.nivraPrefs = { schedule: 'always' };
  p = await prefs.loadPrefs();
  assert.equal(p.schedule, 'off');
  assert.equal(p.scheduleNight, 'night');
  assert.equal(p.dayStart, 420);
  assert.equal(p.nightStart, 1140);
});

test('every profile can be picked for the schedule', async () => {
  for (const key of Object.keys(prefs.PROFILES)) {
    store.nivraPrefs = { scheduleDay: key, scheduleNight: key };
    const p = await prefs.loadPrefs();
    assert.equal(p.scheduleDay, key);
    assert.equal(p.scheduleNight, key);
  }
});

test('the D key look keeps a valid non-Original look only', async () => {
  store.nivraPrefs = { toggleBack: { mode: 'sepia', brightness: 400, contrast: 90 } };
  assert.deepEqual((await prefs.loadPrefs()).toggleBack, { mode: 'sepia', brightness: 150, contrast: 90 });
  store.nivraPrefs = { toggleBack: { mode: 'original', brightness: 100, contrast: 100 } };
  assert.equal((await prefs.loadPrefs()).toggleBack, null);
  store.nivraPrefs = { toggleBack: 'x' };
  assert.equal((await prefs.loadPrefs()).toggleBack, null);
});

test('reading tool settings are sanitized', async () => {
  store.nivraPrefs = { focusAid: 'paragraph', speechRate: 1.4, speechVoice: 'Local voice', speechOnline: true };
  let p = await prefs.loadPrefs();
  assert.equal(p.focusAid, 'paragraph');
  assert.equal(p.speechRate, 1.4);
  assert.equal(p.speechVoice, 'Local voice');
  assert.equal(p.speechOnline, true);
  store.nivraPrefs = { focusAid: 'zoom', speechRate: 9, speechVoice: 42, speechOnline: 'yes' };
  p = await prefs.loadPrefs();
  assert.equal(p.focusAid, 'off');
  assert.equal(p.speechRate, 2);
  assert.equal(p.speechVoice, '');
  assert.equal(p.speechOnline, false, 'online voices only on an explicit true');
  store.nivraPrefs = { speechRate: 'fast' };
  assert.equal((await prefs.loadPrefs()).speechRate, 1);
  store.nivraPrefs = { speechRate: null };
  assert.equal((await prefs.loadPrefs()).speechRate, 1);
});
