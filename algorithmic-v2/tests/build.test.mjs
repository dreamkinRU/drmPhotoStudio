import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {budgetBytes, preflight, resolutionMP, workingSize} from '../src/runtime/planning.mjs';

test('build recreates the checked-in HTML and --check detects drift without rewriting', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'algorithmic-'));
  t.after(() => rmSync(cwd, {recursive: true, force: true}));
  for (const dir of ['build', 'src']) {
    cpSync(new URL('../' + dir, import.meta.url), join(cwd, dir), {recursive: true});
  }
  const run = (...args) => execFileSync(process.execPath, ['build/build.mjs', ...args],
    {cwd, stdio: 'pipe'});
  const path = join(cwd, 'index.html');
  run();
  assert.deepEqual(readFileSync(path), readFileSync(new URL('../index.html', import.meta.url)));
  run('--check');
  writeFileSync(path, 'stale');
  assert.throws(() => run('--check'), /Stale index.html/);
  assert.equal(readFileSync(path, 'utf8'), 'stale');
});

test('standalone HTML includes the G3 resolution planner and five choices', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="resolution"'));
  assert.ok(html.includes('function workingSize'));
  assert.ok(html.includes('function preflight'));
  for (const mp of resolutionMP) assert.ok(html.includes(`value="${mp}"`));
});

test('the working grid respects every pixel cap, aspect ratio and orientation', () => {
  assert.deepEqual(resolutionMP, [0.5, 1, 2, 4, 8]);
  for (const mp of resolutionMP) {
    for (const [w, h] of [[6000, 4000], [3000, 4000], [800, 600], [4021, 4021]]) {
      const {width, height} = workingSize(w, h, mp);
      const scale = Math.min(1, Math.sqrt(mp * 1e6 / (w * h)));
      assert.ok(width * height <= mp * 1e6);
      assert.ok(width <= w && height <= h);
      assert.ok(Math.abs(width - w * scale) < 1 && Math.abs(height - h * scale) < 1);
    }
  }
  assert.deepEqual(workingSize(4000, 3000), {width: 2309, height: 1732});
  assert.deepEqual(workingSize(704, 775), {width: 704, height: 775});
  assert.deepEqual(workingSize(4000, 2000, 8), {width: 4000, height: 2000});
});

test('reject invalid dimensions, extreme aspect ratios and unlisted resolutions', () => {
  for (const args of [[1, 10], [NaN, 30], [20.4, 10], [30, 20, 3], [30, 20, '4'],
    [2, 300000, 0.5], [Number.MAX_SAFE_INTEGER, 40]]) {
    assert.throws(() => workingSize(...args), RangeError);
  }
  assert.throws(() => preflight(1e8, 3e7), RangeError);
});

test('preflight accounts for source decode separately from the capped processing grid', () => {
  const exact = preflight(4000, 2000, 8);
  assert.equal(exact.processBytes, 500_000_000);
  assert.equal(exact.peakBytes, budgetBytes);
  assert.equal(exact.fits, true);
  assert.equal(preflight(6000, 4000, 4).fits, true);
  const huge = preflight(12000, 10000, 0.5);
  assert.ok(huge.decodeBytes > budgetBytes);
  assert.equal(huge.peakBytes, huge.decodeBytes);
  assert.equal(huge.fits, false);
});
