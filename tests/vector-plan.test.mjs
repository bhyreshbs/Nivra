import test from 'node:test';
import assert from 'node:assert/strict';

const { brightnessSteps, contrastSteps, affineSteps, vectorPlan, blendChannel } =
  await import('../transformations/vector-plan.js');
const { SEPIA, CUSTOM_PRESETS, paperTransfer } = await import('../transformations/paper.js');

const clamp01 = v => Math.min(1, Math.max(0, v));
const SAMPLES = Array.from({ length: 21 }, (_, i) => i / 20);

/** Run the separable steps over one channel value of channel `ch`. */
function apply(steps, x, ch = 0) {
  return steps.reduce((v, s) => blendChannel(s.bm, v, s.rgb[ch], s.ca ?? 1), x);
}

function assertClose(actual, expected, msg, tol = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: got ${actual}, want ${expected}`);
}

test('brightness steps match CSS brightness() (clamped)', () => {
  for (const b of [10, 50, 80, 95, 105, 120, 150, 200]) {
    const steps = brightnessSteps(b);
    for (const x of SAMPLES) assertClose(apply(steps, x), clamp01(x * b / 100), `b=${b} x=${x}`);
  }
  assert.deepEqual(brightnessSteps(100), []);
});

test('contrast steps match CSS contrast() (clamped)', () => {
  for (const c of [0, 30, 70, 95, 110, 130, 180, 250]) {
    const k = c / 100;
    const steps = contrastSteps(c);
    for (const x of SAMPLES) assertClose(apply(steps, x), clamp01((x - 0.5) * k + 0.5), `c=${c} x=${x}`);
  }
  assert.deepEqual(contrastSteps(100), []);
});

test('affine steps reproduce intercept + slope·x per channel, negative slopes included', () => {
  const cases = [
    { slope: [0.5, 0.4, 0.3], intercept: [0.2, 0.3, 0.4] },
    { slope: [-0.8, -0.6, -0.9], intercept: [0.9, 0.8, 0.95] },
    { slope: [0.6, -0.3, 0.1], intercept: [0.1, 0.5, 0.0] },
    { slope: [1, 1, 1], intercept: [0, 0, 0] },
  ];
  for (const { slope, intercept } of cases) {
    const steps = affineSteps(slope, intercept);
    for (let ch = 0; ch < 3; ch++) {
      for (const x of SAMPLES) {
        assertClose(apply(steps, x, ch), clamp01(intercept[ch] + slope[ch] * x),
          `slope=${slope[ch]} a=${intercept[ch]} x=${x}`, 1e-6);
      }
    }
  }
  assert.deepEqual(affineSteps([1, 1, 1], [0, 0, 0]), [], 'identity needs no steps');
});

test('original at 100/100 is the untouched file', () => {
  const p = vectorPlan({ mode: 'original' });
  assert.equal(p.identity, true);
  assert.equal(vectorPlan({ mode: 'original', brightness: 120 }).identity, false);
});

test('light paper (Sepia) maps white to the paper colour and black to the text colour', () => {
  const p = vectorPlan({ mode: 'sepia', paper: SEPIA });
  assert.equal(p.lumInvert, false);
  assert.equal(p.pipeline, true);
  const { funcs } = paperTransfer(SEPIA.bg, SEPIA.text);
  for (let ch = 0; ch < 3; ch++) {
    assertClose(apply(p.steps, 1, ch), funcs[ch].intercept + funcs[ch].slope, 'white → bg', 1e-6);
    assertClose(apply(p.steps, 0, ch), funcs[ch].intercept, 'black → text', 1e-6);
  }
});

test('dark paper inverts first, then maps the inverted page onto the paper colours', () => {
  const dark = CUSTOM_PRESETS.find(pr => paperTransfer(pr.bg, pr.text).hueRotate !== 0);
  assert.ok(dark, 'a dark preset exists');
  const p = vectorPlan({ mode: 'custom', paper: dark });
  assert.equal(p.lumInvert, true);
  assert.equal(p.skipDarkPages, true);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const bg = hex(dark.bg), text = hex(dark.text);
  // After the luminosity invert, white paper is black (0) and black text is white (1).
  for (let ch = 0; ch < 3; ch++) {
    assertClose(apply(p.steps, 0, ch), bg[ch], 'paper → bg', 1e-3);
    assertClose(apply(p.steps, 1, ch), text[ch], 'text → text colour', 1e-3);
  }
});

test('modes produce the expected kinds of plan', () => {
  assert.deepEqual(vectorPlan({ mode: 'true-invert' }).steps, [{ bm: 'Difference', rgb: [1, 1, 1] }]);
  assert.equal(vectorPlan({ mode: 'grayscale' }).steps[0].bm, 'Saturation');
  const sd = vectorPlan({ mode: 'smart-dark' });
  assert.deepEqual([sd.lumInvert, sd.pipeline, sd.skipDarkPages, sd.steps.length], [true, true, true, 0]);
  const hc = vectorPlan({ mode: 'high-contrast' });
  for (const x of SAMPLES) assertClose(apply(hc.steps, x), clamp01(clamp01((x - 0.5) * 1.8 + 0.5) * 0.9), `hc x=${x}`);
  // User brightness / contrast always come last, as on screen.
  const tail = vectorPlan({ mode: 'true-invert', brightness: 80, contrast: 120 }).steps.slice(1);
  assert.deepEqual(tail, [...brightnessSteps(80), ...contrastSteps(120)]);
});
