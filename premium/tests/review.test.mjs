import test from 'node:test';
import assert from 'node:assert/strict';
import {qualityChecks} from '../diagnostics/review.mjs';
import {ref2ReviewZones} from '../diagnostics/anatomy.mjs';

test('G2 exposes known photo failures and treats the G4 boundaries as inclusive', () => {
  function measure(crown, face, background) {
    const zones = {};
    for (const [id, foreground] of Object.entries({
      'crown-core': crown, face, 'background-above-shoulder': background,
    })) zones[id] = {foreground, rect:ref2ReviewZones[id]};
    return qualityChecks(zones).map(q => q.met);
  }
  assert.deepEqual(measure(0,13200,159), [false,true,false]);
  assert.deepEqual(measure(2280,13200,8), [true,true,true]);
  assert.deepEqual(measure(2279,13199,9), [false,false,false]);
  assert.throws(() => measure(2401,13200,8));
});
