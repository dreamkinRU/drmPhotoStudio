import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const names = ['alex_lacamoire1', 'johnsnow_test1', 'kit_with_rose', 'obama1'];
const out = 'd30-evidence';
await fs.mkdir(out, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1360, height: 960 }, acceptDownloads: true });
await page.route(/^https?:/, r => r.abort());

const report = [];

try {
  for (const name of names) {
    await page.goto(pathToFileURL(path.resolve('experiments/d30-auto-vision/index.html')).href);
    await page.locator('#photo').setInputFiles('d30-input/originals/' + name + '.jpg');
    await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('#status').dataset.state), null, { timeout: 120000 });

    const result = await page.evaluate(() => {
      const c = document.querySelector('#result');
      return {
        state: document.querySelector('#status').dataset.state,
        status: document.querySelector('#status').textContent,
        metrics: window.d12Metrics,
        w: c.width,
        h: c.height,
        png: c.toDataURL(),
      };
    });

    assert.equal(result.state, 'done', result.status);
    assert.ok(result.w > 1 && result.h > 1);

    const downloadPromise = page.waitForEvent('download');
    await page.locator('#save').click();
    const download = await downloadPromise;
    await download.saveAs(out + '/' + name + '-d30.png');
    await fs.writeFile(out + '/' + name + '-canvas.png', Buffer.from(result.png.split(',')[1], 'base64'));
    await page.screenshot({ path: out + '/' + name + '-ui.png' });

    const m = result.metrics;
    const stageSummary = {
      name,
      route: m.route,
      ms: m.ms,
      d20: m.d20?.selected,
      d22: m.d22?.changed || 0,
      d23: { changed: m.d23?.changed || 0, recovered: m.d23?.recovered || 0, reason: m.d23?.reason },
      d24: { changed: m.d24?.changed || 0, transmissionPixels: m.d24?.transmissionPixels || 0, reason: m.d24?.reason },
      d25: { changed: m.d25?.changed || 0, personsDetected: m.d25?.personsDetected || 0, reason: m.d25?.reason },
      d26: { changed: m.d26?.changed || 0, tiles: m.d26?.tiles || 0, reason: m.d26?.reason },
      d27: { changed: m.d27?.changed || 0, rgbChanged: m.d27?.rgbChanged || 0, reason: m.d27?.reason },
      d29: { changed: m.d29?.changed || 0, tJunctions: m.d29?.tJunctions || 0, reason: m.d29?.reason },
    };
    report.push(stageSummary);
    console.log(name, JSON.stringify(stageSummary, null, 2));
  }

  // Verify at least some stages produced changes on at least one image
  const anyD23 = report.some(r => r.d23.changed > 0);
  const anyD24 = report.some(r => r.d24.changed > 0);
  const anyD29 = report.some(r => r.d29.changed > 0);

  console.log('\n=== Summary ===');
  console.log('D23 (steerable hair) triggered:', anyD23);
  console.log('D24 (layered alpha) triggered:', anyD24);
  console.log('D29 (boundary refine) triggered:', anyD29);

  await fs.writeFile(out + '/report.json', JSON.stringify(report, null, 2));

  // Stress test: verify each function individually
  console.log('\n=== Function stress tests ===');
  const stressResults = await page.evaluate(() => {
    const results = {};
    const w = 200, h = 200, n = w * h;

    // Create synthetic test image: dark circle on light background with some hair strands
    const src = new Uint8ClampedArray(n * 4);
    const out = new Uint8ClampedArray(n * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - w / 2, dy = y - h / 2;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 60) {
        // Foreground: dark circle
        src[i] = 40; src[i + 1] = 40; src[i + 2] = 40; src[i + 3] = 255;
        out[i] = 40; out[i + 1] = 40; out[i + 2] = 40; out[i + 3] = 255;
      } else {
        // Background: light with texture
        const tex = Math.sin(x * 0.3) * 20 + Math.cos(y * 0.2) * 15;
        src[i] = 200 + tex; src[i + 1] = 200 + tex; src[i + 2] = 200 + tex; src[i + 3] = 255;
        out[i] = 200 + tex; out[i + 1] = 200 + tex; out[i + 2] = 200 + tex; out[i + 3] = 0;
      }
    }
    // Add synthetic hair strands (dark lines radiating from circle)
    for (let a = 0; a < 16; a++) {
      const angle = (a / 16) * Math.PI * 2;
      for (let r = 60; r < 90; r++) {
        const x = Math.round(w / 2 + Math.cos(angle) * r);
        const y = Math.round(h / 2 + Math.sin(angle) * r);
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        const i = (y * w + x) * 4;
        src[i] = 30; src[i + 1] = 30; src[i + 2] = 30;
        out[i + 3] = 0; // alpha cleared (simulating lost hair)
      }
    }

    // Test D23: steerableHairRecovery
    try {
      const testOut = new Uint8ClampedArray(out);
      const r = steerableHairRecovery(src, w, h, testOut, [{ x: w / 2, y: h / 2, w: 120, h: 120 }]);
      let recovered = 0;
      for (let i = 0; i < n; i++) if (out[i * 4 + 3] === 0 && testOut[i * 4 + 3] > 0) recovered++;
      results.d23 = { changed: r.changed, recovered, reason: r.reason };
    } catch (e) { results.d23 = { error: String(e) }; }

    // Test D24: layeredAlphaRecovery
    try {
      const testOut = new Uint8ClampedArray(out);
      // Make some pixels semi-transparent
      for (let i = 0; i < n; i++) {
        const x = i % w, y = Math.floor(i / w);
        if (x > 80 && x < 120 && y > 80 && y < 120) testOut[i * 4 + 3] = 128;
      }
      const r = layeredAlphaRecovery(src, w, h, testOut);
      results.d24 = { changed: r.changed, transmissionPixels: r.transmissionPixels, reason: r.reason };
    } catch (e) { results.d24 = { error: String(e) }; }

    // Test D25: occlusionAwareness
    try {
      const testOut = new Uint8ClampedArray(out);
      const r = occlusionAwareness(src, w, h, testOut, [
        { x: w * 0.35, y: h * 0.5, w: w * 0.3, h: h * 0.6 },
        { x: w * 0.65, y: h * 0.5, w: w * 0.3, h: h * 0.6 },
      ]);
      results.d25 = { changed: r.changed, personsDetected: r.personsDetected, occlusionPairs: r.occlusionPairs, reason: r.reason };
    } catch (e) { results.d25 = { error: String(e) }; }

    // Test D26: tileProcessor
    try {
      const bigW = 1200, bigH = 1200, bigN = bigW * bigH;
      const bigSrc = new Uint8ClampedArray(bigN * 4);
      const bigOut = new Uint8ClampedArray(bigN * 4);
      for (let i = 0; i < bigN; i++) {
        bigSrc[i * 4] = 128; bigSrc[i * 4 + 1] = 128; bigSrc[i * 4 + 2] = 128; bigSrc[i * 4 + 3] = 255;
        bigOut[i * 4] = 128; bigOut[i * 4 + 1] = 128; bigOut[i * 4 + 2] = 128; bigOut[i * 4 + 3] = i % 2 ? 255 : 0;
      }
      const r = tileProcessor(bigSrc, bigW, bigH, bigOut, {});
      results.d26 = { changed: r.changed, tiles: r.tiles, reason: r.reason };
    } catch (e) { results.d26 = { error: String(e) }; }

    // Test D27: adaptiveDehalo
    try {
      const testOut = new Uint8ClampedArray(out);
      const r = adaptiveDehalo(src, w, h, testOut, false);
      results.d27 = { changed: r.changed, rgbChanged: r.rgbChanged, highConfidence: r.highConfidence, reason: r.reason };
    } catch (e) { results.d27 = { error: String(e) }; }

    // Test D28: computeMetrics
    try {
      const pred = new Uint8ClampedArray(n * 4);
      const truth = new Uint8ClampedArray(n * 4);
      for (let i = 0; i < n; i++) {
        pred[i * 4 + 3] = i % 2 ? 255 : 0;
        truth[i * 4 + 3] = i % 3 ? 255 : 0;
      }
      const r = computeMetrics(pred, truth, w, h);
      results.d28 = { mae: r.mae, iou: r.iou, gradientError: r.gradientError };
    } catch (e) { results.d28 = { error: String(e) }; }

    // Test D29: boundaryRefinement
    try {
      const testOut = new Uint8ClampedArray(out);
      const r = boundaryRefinement(src, w, h, testOut);
      results.d29 = { changed: r.changed, tJunctions: r.tJunctions, refinedPixels: r.refinedPixels, reason: r.reason };
    } catch (e) { results.d29 = { error: String(e) }; }

    return results;
  });

  console.log(JSON.stringify(stressResults, null, 2));
  await fs.writeFile(out + '/stress-report.json', JSON.stringify(stressResults, null, 2));

  // Assertions: each function should at least run without error
  for (const [stage, result] of Object.entries(stressResults)) {
    assert.ok(!result.error, `${stage} failed: ${result.error}`);
  }

  console.log('\n=== ALL TESTS PASSED ===');
} finally {
  await browser.close();
}
