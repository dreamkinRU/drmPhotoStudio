import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('stable mobile prioritizes result and preserves desktop grid', () => {
  const html = read('index.html');
  assert.ok(html.includes('v0.5.2'));
  assert.ok(html.includes('href="./v2/"'));
  assert.ok(html.includes('href="./v3/"'));
  assert.ok(html.includes('.views{display:contents}.views .preview:last-child{order:2}.views .preview:first-child{order:4}.options{order:3;'));
  const desktop = html.split('@media(max-width:720px)', 1)[0];
  assert.ok(desktop.includes('.views{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'));
});

test('Pages restores immutable version packages and smoke-tests links', () => {
  const workflow = read('.github/workflows/pages.yml');
  for (const required of [
    'drmPhotoStudio-v3.0.0-browser.zip',
    'drmPhotoStudio-v0.6.1-rc.1-browser.zip',
    'sha256sum --check SHA256SUMS',
    "sed -i 's#  preview/#  #'",
    'sha256sum --check model-sha256.txt',
    'd33b2ea53547a04f8d5d2d4c33e8b199d518a91b',
    'c7acaa3793b979d0288e8afd24f1375377bcf51c',
    'path: site',
    '/v2/build-sha.txt',
    '/v3/build-sha.txt',
  ]) assert.ok(workflow.includes(required), `Missing Pages contract: ${required}`);
});

test('v0.5.2 release is gated and linked', () => {
  const workflow = read('.github/workflows/release-v052.yml');
  const notes = read('docs/RELEASE_V052.md');
  for (const gate of ['pages.yml', 'inference.yml', 'matte-v3.yml', 'mobile-model-benchmark.yml']) {
    assert.ok(workflow.includes(gate), `Missing release gate: ${gate}`);
  }
  assert.ok(workflow.includes('gh release create v0.5.2'));
  assert.ok(workflow.includes('--notes-file'));
  for (const link of [
    'https://dreamkinru.github.io/drmPhotoStudio/',
    'https://dreamkinru.github.io/drmPhotoStudio/v2/',
    'https://dreamkinru.github.io/drmPhotoStudio/v3/',
  ]) assert.ok(notes.includes(link), `Missing release link: ${link}`);
  assert.ok(notes.includes('D35 remains'));
});
