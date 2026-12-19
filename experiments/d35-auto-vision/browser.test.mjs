import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const publicNames = ['alex_lacamoire1', 'johnsnow_test1', 'kit_with_rose', 'obama1'];
const fixtureRoot = process.env.D35_FIXTURE_DIR || 'd35-input/originals';
const out = process.env.D35_EVIDENCE_DIR || 'd35-evidence';
const fixtures = [
  ...publicNames.map(name => ({ name, input: path.join(fixtureRoot, name + '.jpg') })),
  { name: 'user-photo', input: 'experiments/evidence/user-photo/original.jpg' },
  { name: 'ref2-sweater', input: 'experiments/evidence/ref2-sweater/original.png' },
];
const ref2Zones = {
  'crown-notch': { x: 470, y: 110, w: 30, h: 200 },
  face: { x: 330, y: 170, w: 120, h: 110 },
  'background-fragment': { x: 560, y: 317, w: 80, h: 72 },
};

await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1360, height: 960 }, acceptDownloads: true });
await page.route(/^https?:/, route => route.abort());
const report = [];

async function runVersion(version, fixture, diagnostic = false) {
  const url = pathToFileURL(path.resolve('experiments/' + version + '-auto-vision/index.html')).href;
  await page.goto(url + (diagnostic ? '?d35=1' : ''));
  await page.locator('#photo').setInputFiles(fixture.input);
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('#status').dataset.state), null, { timeout: 120000 });
  const result = await page.evaluate(zones => {
    const canvas = document.querySelector('#result');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const alpha = [];
    for (let i = 3; i < data.length; i += 4) alpha.push(data[i]);
    const crops = {};
    if (document.querySelector('#status').dataset.state === 'done' && canvas.width === 704 && canvas.height === 775) {
      for (const [name, zone] of Object.entries(zones)) {
        const crop = document.createElement('canvas');
        crop.width = zone.w * 3;
        crop.height = zone.h * 3;
        const context = crop.getContext('2d');
        context.fillStyle = '#ff00ff';
        context.fillRect(0, 0, crop.width, crop.height);
        context.imageSmoothingEnabled = false;
        context.drawImage(canvas, zone.x, zone.y, zone.w, zone.h, 0, 0, crop.width, crop.height);
        crops[name] = crop.toDataURL();
      }
    }
    return {
      title: document.title,
      state: document.querySelector('#status').dataset.state,
      status: document.querySelector('#status').textContent,
      metrics: window.d12Metrics,
      w: canvas.width,
      h: canvas.height,
      png: canvas.toDataURL(),
      alpha,
      crops,
    };
  }, ref2Zones);
  assert.equal(result.state, 'done', result.status);
  assert.ok(result.w > 1 && result.h > 1);
  const tag = fixture.name + (diagnostic ? '-diagnostic' : '');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#save').click();
  const download = await downloadPromise;
  const downloadPath = path.join(out, tag + '-' + version + '.png');
  await download.saveAs(downloadPath);
  const downloadSha256 = createHash('sha256').update(await fs.readFile(downloadPath)).digest('hex');
  await fs.writeFile(path.join(out, tag + '-' + version + '-canvas.png'), Buffer.from(result.png.split(',')[1], 'base64'));
  await page.screenshot({ path: path.join(out, tag + '-' + version + '-ui.png') });
  for (const [zone, data] of Object.entries(result.crops)) {
    await fs.writeFile(path.join(out, tag + '-' + version + '-' + zone + '.png'), Buffer.from(data.split(',')[1], 'base64'));
  }
  return { ...result, downloadSha256 };
}

function compare(a, b) {
  let changed = 0, added = 0, removed = 0, nonzeroA = 0, nonzeroB = 0, opaqueA = 0, opaqueB = 0;
  let newForeground = 0, lostForeground = 0, absoluteDelta = 0;
  for (let i = 0; i < a.alpha.length; i++) {
    const x = a.alpha[i], y = b.alpha[i];
    nonzeroA += +(x > 0);
    nonzeroB += +(y > 0);
    opaqueA += +(x === 255);
    opaqueB += +(y === 255);
    absoluteDelta += Math.abs(x - y);
    newForeground += +(x < 128 && y >= 128);
    lostForeground += +(x >= 128 && y < 128);
    if (x !== y) {
      changed++;
      added += +(y > x);
      removed += +(y < x);
    }
  }
  return {
    changed, added, removed, newForeground, lostForeground,
    nonzeroD34: nonzeroA, nonzeroD35: nonzeroB, deltaNonzero: nonzeroB - nonzeroA,
    opaqueD34: opaqueA, opaqueD35: opaqueB, deltaOpaque: opaqueB - opaqueA,
    alphaMAE: absoluteDelta / a.alpha.length,
  };
}

function zoneStats(a, b, zone) {
  const read = result => {
    let nonzero = 0, foreground = 0, opaque = 0, alphaSum = 0;
    for (let y = zone.y; y < zone.y + zone.h; y++) for (let x = zone.x; x < zone.x + zone.w; x++) {
      const alpha = result.alpha[y * result.w + x];
      nonzero += +(alpha > 0);
      foreground += +(alpha >= 128);
      opaque += +(alpha === 255);
      alphaSum += alpha;
    }
    const total = zone.w * zone.h;
    return { nonzero, foreground, opaque, meanAlpha: alphaSum / total };
  };
  let changed = 0, added = 0, removed = 0, newForeground = 0, lostForeground = 0;
  for (let y = zone.y; y < zone.y + zone.h; y++) for (let x = zone.x; x < zone.x + zone.w; x++) {
    const i = y * a.w + x, x0 = a.alpha[i], x1 = b.alpha[i];
    changed += +(x0 !== x1);
    added += +(x1 > x0);
    removed += +(x1 < x0);
    newForeground += +(x0 < 128 && x1 >= 128);
    lostForeground += +(x0 >= 128 && x1 < 128);
  }
  return { rect: zone, total: zone.w * zone.h, d34: read(a), d35: read(b), changed, added, removed, newForeground, lostForeground };
}

try {
  for (const fixture of fixtures) {
    const base = await runVersion('d34', fixture);
    const candidate = await runVersion('d35', fixture);
    assert.equal(base.w, candidate.w);
    assert.equal(base.h, candidate.h);
    assert.equal(base.alpha.length, candidate.alpha.length);
    assert.equal(candidate.title, 'drmPhotoStudio D35 Crown Prior');
    const comparison = compare(base, candidate);
    const row = {
      name: fixture.name,
      ...comparison,
      pngIdentical: base.png === candidate.png,
      downloadIdentical: base.downloadSha256 === candidate.downloadSha256,
      d34: base.metrics,
      d35: candidate.metrics,
    };
    assert.equal(comparison.changed, 0, `D35 default changed ${fixture.name} alpha`);
    assert.equal(row.pngIdentical, true, `D35 default changed ${fixture.name} canvas PNG`);
    assert.equal(row.downloadIdentical, true, `D35 default changed ${fixture.name} downloaded PNG`);
    if (fixture.name === 'ref2-sweater') {
      row.zones = Object.fromEntries(Object.entries(ref2Zones).map(([name, zone]) => [name, zoneStats(base, candidate, zone)]));
      assert.equal(row.zones.face.total, 13200);
      assert.equal(row.zones.face.changed, 0, 'D35 changed the protected ref2 face zone');
      if (process.env.D35_TEST_OPT_IN === '1') {
        const diagnostic = await runVersion('d35', fixture, true);
        const diagnosticComparison = compare(base, diagnostic);
        row.diagnostic = {
          ...diagnosticComparison,
          pngIdentical: base.png === diagnostic.png,
          downloadIdentical: base.downloadSha256 === diagnostic.downloadSha256,
          zones: Object.fromEntries(Object.entries(ref2Zones).map(([name, zone]) => [name, zoneStats(base, diagnostic, zone)])),
        };
        assert.ok(diagnosticComparison.changed > 0, 'D35 diagnostic opt-in did not activate');
        assert.equal(row.diagnostic.zones.face.changed, 0, 'D35 diagnostic changed the protected ref2 face zone');
      }
    }
    report.push(row);
    console.log(fixture.name, { changed: comparison.changed, pngIdentical: row.pngIdentical, downloadIdentical: row.downloadIdentical, deltaNonzero: comparison.deltaNonzero });
    if (row.zones) console.log('ref2 zones', Object.fromEntries(Object.entries(row.zones).map(([name, zone]) => [name, { d34: zone.d34.foreground, d35: zone.d35.foreground, changed: zone.changed }])));
    if (row.diagnostic) console.log('ref2 diagnostic opt-in', { changed: row.diagnostic.changed, crown: row.diagnostic.zones['crown-notch'], faceChanged: row.diagnostic.zones.face.changed });
  }
  assert.equal(report.length, 6);
  console.log('=== D35 SAFE-DEFAULT TESTS DONE ===');
} finally {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
