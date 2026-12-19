import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {evidenceIdentity} from '../algorithmic-v2/identity.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sha256 = file => createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
const walk = directory => {
  const absolute = path.join(root, directory);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute, {withFileTypes: true}).flatMap(entry => {
    const relative = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(relative) : [relative.split(path.sep).join('/')];
  }).sort();
};

test('LightLM stable files remain byte-identical', () => {
  const expected = {
    'index.html': '85d7bf4389b9f601ef9be011b4bf102a2f2bc4d8d35510c3e7c594268fb23bd9',
    'README.md': '7fb473e93346c7560cee424ccd7e77e5ff416983e69fd2fe8e8c96c8ad7148d9',
    'docs/RELEASE_V052.md': '546e09067d68a4f99fda49bd5662c11e86bf2cd6ab30218ae604791a77bbf23c',
    '.github/workflows/pages.yml': 'f543463eb4c89c59f53252bad0841ca8d86422344aa42ab381229e55397f1839',
    '.github/workflows/inference.yml': '82bca3a979f5fe875ce0b71b8f49b7d9397f273b41f636f372782bef21c45d2a',
    '.github/workflows/release-v052.yml': 'c9b2f43a5ec4abead60bfd2630f3882597544ccaaf6482da11350d89780b1b55',
  };
  for (const [file, digest] of Object.entries(expected)) assert.equal(sha256(file), digest, `${file} changed the frozen LightLM product`);
});

test('Algorithmic v2 HTML is self-contained and has current identity', () => {
  const html = read('algorithmic-v2/index.html');
  for (const required of [
    "default-src 'none'",
    "connect-src 'none'",
    "worker-src blob:",
    "img-src blob: data:",
    '<title>drmPhotoStudio Algorithmic v2</title>',
    'drmPhotoStudio · Algorithmic v2',
    "engine:'Algorithmic v2'",
    "a.download=fileName+'-algorithmic-v2.png'",
    'window.algorithmicV2Metrics',
  ]) assert.ok(html.includes(required), `Missing offline/identity contract: ${required}`);
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.doesNotMatch(html, /fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|<script[^>]+src|<link[^>]+href/i);
  assert.doesNotMatch(html, /onnxruntime|tensorflow|tfjs|birefnet|\.(?:onnx|tflite|pth|pt|wasm)\b/i);
  assert.ok(!html.includes('<title>drmPhotoStudio D22'));
  assert.ok(!html.includes("'-D34.png'"));
});

test('Only the approved ref2 fixture is present', () => {
  assert.deepEqual(walk('algorithmic-v2/fixtures'), ['algorithmic-v2/fixtures/ref2-sweater/original.png']);
  assert.equal(sha256('algorithmic-v2/fixtures/ref2-sweater/original.png'), '62f5792a116760d6b692ce1c011712793783e849047a86cc8550b0709b472353');
});

test('Algorithmic v2 package contains no model artifacts', () => {
  const files = walk('algorithmic-v2');
  assert.ok(files.includes('algorithmic-v2/index.html'));
  assert.ok(files.includes('algorithmic-v2/browser.test.mjs'));
  assert.ok(files.includes('algorithmic-v2/README.md'));
  assert.deepEqual(files.filter(file => /\.(?:onnx|tflite|pt|pth|bin|wasm|gguf|safetensors)$/i.test(file)), []);
});

test('Offline CI covers package, fixture, guides, tests, and frozen files', () => {
  const workflow = read('.github/workflows/offline-v2.yml');
  for (const required of [
    'pull_request:',
    "branches: [main, 'alg/integration']",
    'node --test algorithmic-v2/tests/*.test.mjs',
    'node --test tests/algorithmic-v2.test.mjs tests/release-lessons.test.mjs tests/stable-release.test.mjs',
    'node algorithmic-v2/browser.test.mjs',
    'path: algorithmic-v2-evidence',
  ]) assert.ok(workflow.includes(required), `Missing offline CI contract: ${required}`);
  const pathFilters = workflow.split('\n').filter(line => line.trim().startsWith('paths:'));
  assert.ok(pathFilters.length >= 2);
  for (const file of [
    'docs/algorithmic/**',
    'algorithmic-v2/**',
    '.github/workflows/offline-v2.yml',
    'tests/algorithmic-v2.test.mjs',
    'tests/release-lessons.test.mjs',
    'tests/stable-release.test.mjs',
    'docs/release-lessons.md',
    'AGENTS.md',
    'index.html',
    'README.md',
    'docs/RELEASE_V052.md',
    '.github/workflows/pages.yml',
    '.github/workflows/inference.yml',
    '.github/workflows/release-v052.yml',
  ]) for (const line of pathFilters) assert.ok(line.includes(`'${file}'`), `${file} missing from workflow path filter`);
  assert.ok(!workflow.includes('actions/download-artifact'));
  assert.doesNotMatch(workflow, /onnx|tflite|birefnet|model-sha256|gh release|pages.yml@|actions\/deploy-pages/i);
});

test('Evidence identity uses the exact PR head instead of the merge commit', () => {
  const pullRequest = evidenceIdentity({
    GITHUB_SHA: '5c6b7e9e392f924e718f9c3aced4469444664ee4',
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_RUN_ID: '50506887725',
    GITHUB_RUN_ATTEMPT: '1',
  }, {pull_request: {head: {sha: 'edd4ee5196ac6e392be9f103a0271d25bd088694'}}});
  assert.deepEqual(pullRequest, {
    headSha: 'edd4ee5196ac6e392be9f103a0271d25bd088694',
    eventName: 'pull_request',
    runId: '50506887725',
    runAttempt: '1',
  });
  assert.equal(evidenceIdentity({GITHUB_SHA: 'edd4ee5196ac6e392be9f103a0271d25bd088694'}, {}).headSha, 'edd4ee5196ac6e392be9f103a0271d25bd088694');
  assert.equal(evidenceIdentity({}, {}).headSha, 'local');
});

test('Pages cannot publish Algorithmic v2 implicitly', () => {
  const pages = read('.github/workflows/pages.yml');
  assert.ok(!pages.includes('algorithmic-v2'), 'Pages must not include the unapproved candidate');
  assert.ok(pages.includes("cp index.html inference-worker.js matte-refinement.mjs closed-form-hair.mjs hair-dehalo.mjs dist/"));
  assert.ok(pages.includes('mkdir -p site/v2 site/v3'));
});

test('Working agreement keeps visual and release gates closed', () => {
  for (const file of ['AGENTS.md', 'algorithmic-v2/README.md']) {
    const source = read(file);
    assert.ok(source.includes('docs/release-lessons.md'), `${file} must link the omission checklist`);
    assert.match(source, /visual acceptance/i);
    assert.match(source, /PENDING/);
    assert.match(source, /no neural|без нейросетей/i);
  }
});
