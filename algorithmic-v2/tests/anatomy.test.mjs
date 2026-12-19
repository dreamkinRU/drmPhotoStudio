import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ref2ReviewZones as zones, ref2MaskStats} from '../diagnostics/anatomy.mjs';

test('review rectangles cover 15 distinct sites inside the native ref2 frame', () => {
  const png = readFileSync(new URL('../fixtures/ref2-sweater/original.png', import.meta.url));
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.deepEqual([width, height], [704, 775]);
  assert.equal(Object.keys(zones).length, 15);
  for (const [name, rect] of Object.entries(zones)) {
    assert.match(name, /^[a-z]+(-[a-z]+)*$/);
    const {x, y, w, h} = rect;
    assert.deepEqual(rect, {x, y, w, h});
    assert.ok([x, y, w, h].every(Number.isInteger), name);
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height, name);
    for (const [otherName, other] of Object.entries(zones)) {
      if (otherName <= name) continue;
      assert.ok(x + w <= other.x || other.x + other.w <= x ||
                y + h <= other.y || other.y + other.h <= y, name + ' overlaps ' + otherName);
    }
  }
});

test('compare the same crown, face and leakage samples across revisions', () => {
  assert.deepEqual(zones['crown-core'], {x: 330, y: 70, w: 80, h: 30});
  assert.deepEqual(zones.face, {x: 330, y: 170, w: 120, h: 110});
  assert.deepEqual(zones['background-above-shoulder'], {x: 565, y: 320, w: 10, h: 16});
  assert.deepEqual(zones['background-beside-sleeve'], {x: 686, y: 535, w: 8, h: 30});
  const edge = zones['crown-edge'];
  assert.ok(edge.y < 55 && edge.y + edge.h > 55 && edge.x < 370 && edge.x + edge.w > 370);
});

test('ref2 mask stats counts crown and face', () => {
  const pixels = new Uint8ClampedArray(704 * 775 * 4);
  for (const zone of [zones['crown-core'], zones.face]) {
    for (let y = zone.y; y < zone.y + zone.h; y++) {
      for (let x = zone.x; x < zone.x + zone.w; x++) pixels[(y * 704 + x) * 4 + 3] = 255;
    }
  }
  const result = ref2MaskStats(pixels, 704, 775);
  assert.equal(result.crown.foreground, 2400);
  assert.equal(result.face.foreground, 13200);
});
