import test from 'node:test';
import assert from 'node:assert/strict';
import {strandCase, strandErrors, strandPixelErrors} from '../diagnostics/strands.mjs';

test('subpixel crossing, opaque bundle and enclosed gap have reproducible coverage', () => {
  const sample = strandCase();
  assert.deepEqual(sample, strandCase());
  const {width, alpha, gap, rgba} = sample;
  assert.equal(alpha[60 * width + 48], 0);
  assert.equal(gap[60 * width + 48], 1);
  assert.equal(alpha[60 * width + 36], 255);
  assert.equal(gap[0], 0);
  assert.ok(gap.every((v, i) => !v || alpha[i] === 0));
  const arm = alpha.slice(12 * width, 13 * width);
  assert.ok(arm.slice(0, 48).some(a => a > 0 && a < 255));
  assert.ok(arm.slice(48).some(a => a > 0 && a < 255));
  assert.ok(alpha[23 * width + 48] > 0);
  assert.ok(rgba.every((c, i) => i % 4 !== 3 || c === 255));
});

test('lighting changes the composite while preserving reference alpha', () => {
  const dark = strandCase(), light = strandCase({light: true});
  for (const sample of [dark, light]) {
    const fg = sample.rgba[4 * (60 * sample.width + 36)];
    assert.equal(fg > sample.rgba[0], sample === light);
    const varied = strandCase({gradient: true, light: sample === light});
    assert.notEqual(varied.rgba[0], varied.rgba[4 * (sample.width - 1)]);
    assert.deepEqual(varied.alpha, dark.alpha);
  }
});

test('a perfect reconstruction has zero error, filling a gap costs one opaque pixel', () => {
  const sample = strandCase();
  const output = sample.rgba.slice();
  sample.alpha.forEach((value, i) => { output[4 * i + 3] = value; });
  assert.deepEqual(strandErrors(sample, output), {sad: 0, mse: 0, softMAE: 0, gapMeanAlpha: 0});
  output[4 * sample.gap.indexOf(1) + 3] = 255;
  assert.deepEqual(strandErrors(sample, output), {
    sad: 1, mse: 1 / sample.alpha.length, softMAE: 0,
    gapMeanAlpha: 1 / sample.gap.reduce((sum, v) => sum + v, 0),
  });
  assert.throws(() => strandErrors(sample, output.slice(4)), TypeError);
});

test('soft MAE counts only mixed pixels, missing region has no score', () => {
  const alpha = Uint8Array.of(0, 128, 255);
  const output = new Uint8Array(12);
  output[11] = 255;
  const result = strandErrors({alpha, gap: new Uint8Array(3)}, output);
  assert.equal(result.softMAE, 128 / 255);
  assert.equal(result.gapMeanAlpha, null);
});

test('strand pixel errors count false and lost pixels', () => {
  const reference = Uint8Array.of(0, 255, 255, 0);
  const output = Uint8Array.of(255, 0, 128, 127);
  assert.deepEqual(strandPixelErrors(reference, output), {falsePixels: 1, lostPixels: 1});
});
