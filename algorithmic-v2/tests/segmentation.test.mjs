import test from 'node:test';
import assert from 'node:assert/strict';
import {measureMask, runG4Ab, g4RefinePatch} from '../diagnostics/segmentation.mjs';

test('binary labels are not low-opacity alpha bytes', () => {
  const labels = Uint8Array.of(0, 1, 0, 1);
  assert.deepEqual(measureMask(labels, 2, 2, 'binary'), {
    area: 4, foreground: 2, opaque: 2, transparent: 2, soft: 0, nonzero: 2, meanAlpha: 127.5,
  });
  assert.equal(measureMask(labels, 2, 2, 'alpha').foreground, 0);
  assert.deepEqual(labels, Uint8Array.of(0, 1, 0, 1));
});

test('RGBA ROI uses alpha, inclusive threshold 128, and correct row stride', () => {
  const alpha = [255, 0, 127, 255, 128, 255];
  const rgba = new Uint8ClampedArray(alpha.flatMap(a => [220, 0, 240, a]));
  const roi = {x: 1, y: 0, w: 2, h: 2};
  const expected = {area: 4, foreground: 2, opaque: 1, transparent: 1, soft: 2, nonzero: 3, meanAlpha: 127.5};
  assert.deepEqual(measureMask(rgba, 3, 2, 'rgba', roi), expected);
  assert.deepEqual(measureMask(Uint8Array.from(alpha), 3, 2, 'alpha', roi), expected);
});

test('a stable total can hide both a lost foreground and a leaked background', () => {
  const before = Uint8Array.of(1, 1, 0, 0);
  const after = Uint8Array.of(0, 0, 1, 1);
  const fg = (data, roi) => measureMask(data, 4, 1, 'binary', roi).foreground;
  assert.equal(fg(before), fg(after));
  assert.equal(fg(after, {x: 0, y: 0, w: 2, h: 1}), 0);
  assert.equal(fg(after, {x: 2, y: 0, w: 2, h: 1}), 2);
});

test('rejects invalid formats, sizes, labels and out-of-stage regions', () => {
  const data = Uint8Array.of(2);
  assert.throws(() => measureMask(data, 1, 1, 'binary'), RangeError);
  assert.throws(() => measureMask(data, 1, 1, 'rgba'), RangeError);
  assert.throws(() => measureMask(data, 1, 1, 'unknown'), TypeError);
  assert.throws(() => measureMask(new Float32Array(1), 1, 1, 'alpha'), TypeError);
  for (const w of [-1, 0, 0.5, 2]) {
    assert.throws(() => measureMask(data, 1, 1, 'alpha', {x: 0, y: 0, w, h: 1}), RangeError);
  }
});

test('G4-B isolated A/B: one in-memory texture-term change removes the shoulder leak', {timeout: 300000}, async () => {
  const ab = await runG4Ab();
  assert.equal(ab.fixtureSha256, '62f5792a116760d6b692ce1c011712793783e849047a86cc8550b0709b472353');
  assert.equal(ab.width, 704);
  assert.equal(ab.height, 775);
  assert.equal(ab.baseline.zones.shoulder.foreground, 159, 'documented baseline leak 159/160');
  assert.ok(ab.experiment.zones.shoulder.foreground <= 8, 'G4 target <= 8/160');
  assert.equal(ab.baseline.zones.crown.foreground, 0);
  assert.equal(ab.baseline.zones.face.foreground, 13200);
  for (const zone of ['sleeve', 'crown', 'face']) {
    assert.equal(ab.experiment.zones[zone].foreground, ab.baseline.zones[zone].foreground,
      `${zone} foreground must not regress`);
  }
});

test('G4-B follow-up: low-texture gate localizes the global diff', {timeout: 300000}, async () => {
  const ab = await runG4Ab({patch: g4RefinePatch, label: 'refine'});
  assert.equal(ab.baseline.zones.shoulder.foreground, 159, 'documented baseline leak 159/160');
  assert.ok(ab.experiment.zones.shoulder.foreground <= 8, 'G4 target <= 8/160');
  assert.ok(ab.diff.pixels <= 25413, 'global diff must not exceed the G4-B experiment');
  for (const zone of ['sleeve', 'crown', 'face', 'crown-edge', 'temple-left', 'temple-right', 'ear-left', 'ear-right']) {
    assert.equal(ab.experiment.zones[zone].foreground, ab.baseline.zones[zone].foreground,
      `${zone} foreground must not regress`);
  }
});
