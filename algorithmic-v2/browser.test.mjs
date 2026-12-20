import {ref2ReviewZones} from './diagnostics/anatomy.mjs';
import {strandCase, strandErrors} from './diagnostics/strands.mjs';
import {reviewPage, qualityChecks} from './diagnostics/review.mjs';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {evidenceIdentity} from './identity.mjs';
import {workingSize} from './src/runtime/planning.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pageUrl = pathToFileURL(path.join(root, 'algorithmic-v2/index.html')).href;
const fixture = path.join(root, 'algorithmic-v2/fixtures/ref2-sweater/original.png');
const out = process.env.ALGORITHMIC_V2_EVIDENCE_DIR ? path.resolve(process.env.ALGORITHMIC_V2_EVIDENCE_DIR) : path.join(root, 'algorithmic-v2-evidence');
const desktop = {width: 1360, height: 960};
const mobile = {width: 390, height: 844};
const ref2Zones = {
  'crown-notch': {x: 470, y: 110, w: 30, h: 200},
  ...ref2ReviewZones,
  'background-fragment': {x: 560, y: 317, w: 80, h: 72},
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(await fs.readFile(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
const report = {
  ...evidenceIdentity(process.env, event),
  sourceSha256: digest(await fs.readFile(path.join(root, 'algorithmic-v2/index.html'))),
  fixtureSha256: digest(await fs.readFile(fixture)),
  checkoutSha: process.env.GITHUB_SHA || 'local',
  cases: [],
  strands: [],
  externalRequests: [],
  pageErrors: [],
};

await fs.mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const generator = await browser.newPage();

async function synthetic(kind) {
  const encoded = await generator.evaluate(kind => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (kind === 'synthetic-circle') {
      canvas.width = 96;
      canvas.height = 96;
      context.fillStyle = '#182028';
      context.fillRect(0, 0, 96, 96);
      context.fillStyle = '#e8d8c0';
      context.beginPath();
      context.arc(48, 48, 28, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'synthetic-uniform') {
      canvas.width = 64;
      canvas.height = 64;
      context.fillStyle = '#808080';
      context.fillRect(0, 0, 64, 64);
    } else if (kind === 'synthetic-transparent') {
      canvas.width = 32;
      canvas.height = 32;
      context.fillStyle = '#4080c0';
      context.fillRect(0, 0, 32, 32);
      context.clearRect(0, 0, 16, 32);
    } else {
      throw new Error(`Unknown synthetic input: ${kind}`);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, kind);
  return {name: `${kind}.png`, mimeType: 'image/png', buffer: Buffer.from(encoded, 'base64')};
}

async function runCase(name, input, options = {}) {
  const context = await browser.newContext({viewport: options.viewport || desktop, acceptDownloads: true, offline: true});
  const page = await context.newPage();
  page.on('pageerror', error => report.pageErrors.push(`${name}: ${error.message}`));
  await page.route(/^https?:/, route => {
    report.externalRequests.push(`${name}: ${route.request().url()}`);
    return route.abort();
  });
  try {
    await page.goto(pageUrl);
    assert.equal(await page.locator('#scheme option').count(), 5, 'Five selectable processing schemes required');
    if (options.scheme) await page.locator('#scheme').selectOption(options.scheme);
    if (options.shoulderClean) await page.locator('#shoulder-clean').check();
    assert.equal(await page.title(), 'drmPhotoStudio Algorithmic v2');
    assert.equal(await page.locator('#resolution').inputValue(), '4');
    assert.equal(await page.locator('#resolution option').count(), 5);
    await page.locator('#photo').setInputFiles(input);
    await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('#status').dataset.state), null, {timeout: 120000});
    const state = await page.locator('#status').getAttribute('data-state');
    if (options.expectError) {
      const status = await page.locator('#status').textContent();
      assert.equal(state, 'error', status);
      assert.match(status, /No reliable foreground: insufficient color separation/);
      assert.ok(await page.locator('#save').isDisabled(), 'Rejected input must not offer a PNG export');
      await page.screenshot({path: path.join(out, `${name}-ui.png`), fullPage: true});
      const row = {name, viewport: options.viewport || desktop, state, status};
      report.cases.push(row);
      console.log(name, {state, status});
      return row;
    }
    assert.equal(state, 'done', await page.locator('#status').textContent());
    if (options.resolutionAfter) {
      await page.locator('#resolution').selectOption(String(options.resolutionAfter));
      await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'done', null, {timeout: 120000});
    }
    const zones = name.startsWith('ref2-sweater') ? ref2Zones : {};
    const result = await page.evaluate(zones => {
      const canvas = document.querySelector('#result');
      const context = canvas.getContext('2d');
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let opaque = 0, soft = 0, transparent = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] === 0) transparent++;
        else if (data[i] === 255) opaque++;
        else soft++;
      }
      const alphaAt = (x, y) => data[(y * canvas.width + x) * 4 + 3];
      const zoneResults = {};
      const crops = {};
      for (const [zoneName, zone] of Object.entries(zones)) {
        let zoneOpaque = 0, zoneSoft = 0, zoneTransparent = 0, zoneForeground = 0, zoneNonzero = 0, alphaSum = 0;
        for (let y = zone.y; y < zone.y + zone.h; y++) for (let x = zone.x; x < zone.x + zone.w; x++) {
          const alpha = alphaAt(x, y);
          if (alpha === 0) zoneTransparent++;
          else if (alpha === 255) zoneOpaque++;
          else zoneSoft++;
          zoneForeground += +(alpha >= 128);
          zoneNonzero += +(alpha > 0);
          alphaSum += alpha;
        }
        zoneResults[zoneName] = {rect: zone, opaque: zoneOpaque, soft: zoneSoft, transparent: zoneTransparent, foreground: zoneForeground, nonzero: zoneNonzero, meanAlpha: alphaSum / (zone.w * zone.h)};
        const crop = document.createElement('canvas');
        crop.width = zone.w * 3;
        crop.height = zone.h * 3;
        const cropContext = crop.getContext('2d');
        cropContext.fillStyle = '#ff00ff';
        cropContext.fillRect(0, 0, crop.width, crop.height);
        cropContext.imageSmoothingEnabled = false;
        cropContext.drawImage(canvas, zone.x, zone.y, zone.w, zone.h, 0, 0, crop.width, crop.height);
        crops[zoneName] = crop.toDataURL('image/png');
      }
      return {
        state: document.querySelector('#status').dataset.state,
        status: document.querySelector('#status').textContent,
        metrics: window.algorithmicV2Metrics,
        w: canvas.width,
        h: canvas.height,
        png: canvas.toDataURL('image/png'),
        alpha: {opaque, soft, transparent},
        samples: {topLeft: alphaAt(0, 0), topRight: alphaAt(canvas.width - 1, 0), center: alphaAt(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2))},
        zones: zoneResults,
        crops,
      };
    }, zones);
    assert.equal(result.state, 'done', result.status);
    assert.equal(result.metrics.engine, 'Algorithmic v2');
    assert.equal(result.metrics.scheme, options.scheme || 'smart', 'Selected algorithm scheme must reach the worker');
    assert.ok(result.w > 1 && result.h > 1);
    const canvasBytes = Buffer.from(result.png.split(',')[1], 'base64');
    const canvasSha256 = digest(canvasBytes);
    await fs.writeFile(path.join(out, `${name}-canvas.png`), canvasBytes);
    for (const [zoneName, dataUrl] of Object.entries(result.crops)) await fs.writeFile(path.join(out, `${name}-${zoneName}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#save').click();
    const download = await downloadPromise;
    const downloadName = download.suggestedFilename();
    assert.ok(downloadName.endsWith('-algorithmic-v2.png'), `Stale export name: ${downloadName}`);
    const downloadPath = path.join(out, `${name}-download.png`);
    await download.saveAs(downloadPath);
    const downloadSha256 = digest(await fs.readFile(downloadPath));
    assert.equal(downloadSha256, canvasSha256, `${name}: downloaded PNG differs from canvas PNG`);
    await page.screenshot({path: path.join(out, `${name}-ui.png`), fullPage: true});
    await page.evaluate(() => window.scrollTo(0, 0));
    const layout = await page.evaluate(() => {
      const rect = selector => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return {top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom};
      };
      return {
        result: rect('.views > .pane:last-child'),
        controls: rect('aside'),
        original: rect('.views > .pane:first-child'),
        preview: rect('.views > .pane:last-child .stage'),
        originalCanvas: rect('#source'),
        footer: rect('footer'),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    assert.ok(Math.abs(layout.preview.width - layout.preview.height) < 2, 'Result preview must remain square');
    assert.equal(layout.scrollWidth, layout.innerWidth, 'Layout must not overflow horizontally');
    if (options.mobile) {
      assert.ok(layout.result.top < layout.original.top, 'Mobile result must appear before original');
      assert.ok(layout.original.bottom <= layout.controls.top + 2, 'Mobile controls must follow both photo cards');
      assert.ok(layout.result.width >= 360, `Mobile result is not full-width: ${layout.result.width}`);
      assert.ok(layout.result.top >= 0 && layout.result.bottom <= 844, `Mobile result must fit the first viewport: ${JSON.stringify(layout.result)}`);
    } else {
      assert.ok(Math.abs(layout.result.top - layout.original.top) < 2, 'Desktop result and original must remain side-by-side');
      assert.ok(layout.result.left > layout.original.left, 'Desktop result must remain right of original');
      assert.ok(Math.abs(layout.result.width - layout.original.width) < 2, 'Photo cards must have equal width');
      assert.ok(layout.controls.left >= layout.result.left + layout.result.width - 2, 'Desktop controls must appear right of images');
      assert.ok(Math.abs(layout.controls.top-layout.result.top)<24, 'Desktop controls must align with images');
    }
    assert.ok(layout.footer.top >= layout.controls.bottom - 2, 'Metadata must remain in the footer');
    const row = {
      name,
      viewport: options.viewport || desktop,
      w: result.w,
      h: result.h,
      status: result.status,
      metrics: result.metrics,
      alpha: result.alpha,
      samples: result.samples,
      zones: result.zones,
      layout,
      downloadName,
      canvasSha256,
      downloadSha256,
    };
    if (name === 'ref2-sweater-desktop') {
      report.quality = qualityChecks(row.zones);
      for (const gradient of [false, true]) for (const light of [false, true]) {
        const sample = strandCase({light, gradient});
        const data = await page.evaluate(({rgba, width, height}) => {
          const result = runD13(new Uint8ClampedArray(rgba), width, height,
            {hair: true, closedForm: true, rgbLock: true, d20: true});
          return {pixels: Array.from(result.pixels), route: result.metrics.route};
        }, {rgba: Array.from(sample.rgba), width: sample.width, height: sample.height});
        const errors = strandErrors(sample, Uint8ClampedArray.from(data.pixels));
        report.strands.push({gradient, light, route: data.route, ...errors});
      }
      console.log('Quality measurements', report.quality, report.strands);
      const source = (await fs.readFile(fixture)).toString('base64');
      await fs.writeFile(path.join(out, 'review.html'), reviewPage(report, source, result.png));
    }
    report.cases.push(row);
    console.log(name, {route: result.metrics.route, canvasSha256, downloadSha256, alpha: result.alpha});
    return {...row, png: result.png};
  } finally {
    await context.close();
  }
}

try {
  const ref2Desktop = await runCase('ref2-sweater-desktop', fixture);
  assert.equal(ref2Desktop.w, 704);
  assert.equal(ref2Desktop.h, 775);
  const ref2Mobile = await runCase('ref2-sweater-mobile', fixture, {viewport: mobile, mobile: true});
  assert.deepEqual(ref2Mobile.zones, ref2Desktop.zones);
  const portrait = await runCase('ref2-sweater-portrait', fixture, {scheme: 'portrait'});
  assert.ok(portrait.metrics.rgbHead, 'Independent RGB head must run in portrait mode');
  assert.equal(portrait.metrics.crown, undefined, 'Mechanical crown recovery must be absent');
  assert.equal(portrait.metrics.d22, undefined, 'Legacy geometry must be disabled in portrait mode');
  assert.ok(portrait.metrics.rgbHead.added > 0, 'Portrait must recover real foreground');
  assert.ok(portrait.zones['crown-core'].foreground >= 2280, 'Portrait crown quality gate');
  assert.ok(portrait.metrics.rgbHead.removed >= 0);
  assert.deepEqual(portrait.zones.face, ref2Desktop.zones.face, 'Portrait mode must freeze the face alpha');
  assert.deepEqual(portrait.zones['background-above-shoulder'], ref2Desktop.zones['background-above-shoulder'], 'Portrait mode must not change shoulder background');
  assert.equal(portrait.w, ref2Desktop.w);
  assert.equal(portrait.h, ref2Desktop.h);
  const portraitClean = await runCase('ref2-sweater-portrait-clean', fixture, {scheme: 'portrait', shoulderClean: true});
  assert.ok(portraitClean.metrics.rgbHead, 'RGB head is independent of shoulder cleanup');
  assert.ok(portraitClean.zones['background-above-shoulder'].foreground <= 8, 'Explicit shoulder cleanup must remove connected background');
  assert.deepEqual(portraitClean.zones.face, ref2Desktop.zones.face, 'Shoulder cleanup must preserve face alpha');
  assert.deepEqual(portraitClean.zones['shoulder-left'], portrait.zones['shoulder-left'], 'Shoulder cleanup must protect left garment core');
  assert.deepEqual(portraitClean.zones['shoulder-right'], portrait.zones['shoulder-right'], 'Shoulder cleanup must protect right garment core');
  assert.ok(portraitClean.metrics.shoulderClean?.removed > 0, 'Opt-in shoulder cleanup must produce real alpha changes');
  assert.equal(report.strands.length, 4);
  assert.equal(ref2Mobile.w, 704);
  assert.equal(ref2Mobile.h, 775);
  assert.equal(ref2Mobile.png, ref2Desktop.png, 'Ref2 canvas PNG changed between independent desktop and mobile runs');
  assert.equal(ref2Mobile.downloadSha256, ref2Desktop.downloadSha256, 'Ref2 downloaded PNG changed between independent runs');

  const resolution = await runCase('resolution-ref2', fixture, {resolutionAfter: 0.5});
  const expectedResolution = workingSize(704, 775, 0.5);
  assert.equal(resolution.w, expectedResolution.width);
  assert.equal(resolution.h, expectedResolution.height);

  const circleInput = await synthetic('synthetic-circle');
  const circle = await runCase('synthetic-circle', circleInput);
  assert.equal(circle.w, 96);
  assert.equal(circle.h, 96);
  assert.equal(circle.metrics.route, 'automatic-uniform');
  assert.equal(circle.samples.topLeft, 0, 'Synthetic circle background must be transparent');
  assert.equal(circle.samples.center, 255, 'Synthetic circle foreground must be opaque');

  for (const scheme of ['classic', 'uniform', 'group']) {
    const selection = await runCase(`scheme-${scheme}-circle`, circleInput, {scheme});
    assert.equal(selection.metrics.scheme, scheme, 'Explicit scheme must not be silently replaced');
  }

  const uniform = await runCase('synthetic-uniform', await synthetic('synthetic-uniform'), {expectError: true});
  assert.equal(uniform.state, 'error');

  const transparent = await runCase('synthetic-transparent', await synthetic('synthetic-transparent'));
  assert.equal(transparent.w, 32);
  assert.equal(transparent.h, 32);
  assert.equal(transparent.metrics.route, 'existing-alpha');
  assert.equal(transparent.samples.topLeft, 0, 'Existing transparent alpha must be preserved');
  assert.equal(transparent.samples.topRight, 255, 'Existing opaque alpha must be preserved');

  assert.deepEqual(report.externalRequests, [], 'Algorithmic v2 attempted external HTTP requests');
  assert.deepEqual(report.pageErrors, [], 'Algorithmic v2 produced browser page errors');
  assert.equal(report.cases.length, 11);
  console.log('=== ALGORITHMIC V2 OFFLINE TESTS DONE ===');
} finally {
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await fs.writeFile(path.join(out, 'source-sha256.txt'), `${report.sourceSha256}  algorithmic-v2/index.html\n${report.fixtureSha256}  algorithmic-v2/fixtures/ref2-sweater/original.png\n`);
  await fs.writeFile(path.join(out, 'head-sha.txt'), `${report.headSha}\n`);
  await browser.close();
}
