import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('release lesson IDs and gate fields stay complete', () => {
  const doc = read('docs/release-lessons.md');
  const ids = Array.from(doc.matchAll(/^\| (L-\d{2}) \|/gm), match => match[1]);
  assert.ok(ids.length >= 14);
  assert.deepEqual(ids, ids.map((_, index) => `L-${String(index + 1).padStart(2, '0')}`));
  assert.equal(new Set(ids).size, ids.length);
  for (const section of [
    '## Before opening or updating a PR',
    '## PR gate record',
    '## Visual acceptance',
    '## Release identity',
    'Status: PENDING',
    'Approver: PENDING',
    'Merge target: PENDING',
    'Version: PENDING',
    'Release type: PENDING',
    'Tag/publication approval: PENDING',
  ]) assert.ok(doc.includes(section), `Missing checklist section: ${section}`);
});

test('release checklist Markdown links resolve', () => {
  for (const file of ['README.md', 'docs/release-lessons.md', 'experiments/d35-auto-vision/README.md']) {
    const source = read(file);
    for (const match of source.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1];
      if (target.includes('://') || target.startsWith('#') || target.startsWith('mailto:')) continue;
      const pathname = target.split('#', 1)[0];
      assert.ok(pathname, `${file}: empty link target`);
      const resolved = path.resolve(root, path.dirname(file), pathname);
      assert.ok(fs.existsSync(resolved), `${file}: broken link ${target}`);
    }
  }
});

test('D35 CI enforces the checklist and watches its inputs', () => {
  const workflow = read('.github/workflows/d35-offline.yml');
  assert.ok(workflow.includes('- run: node --test tests/release-lessons.test.mjs'));
  for (const file of ['README.md', 'docs/release-lessons.md', 'tests/release-lessons.test.mjs']) {
    const occurrences = workflow.split(`'${file}'`).length - 1;
    assert.equal(occurrences, 2, `${file} must be in push and pull_request paths`);
  }
});
