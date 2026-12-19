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
  assert.ok(ids.length >= 24);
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
  for (const file of ['README.md', 'AGENTS.md', 'algorithmic-v2/README.md', 'docs/release-lessons.md', 'docs/RELEASE_V052.md']) {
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

test('Pages CI enforces the checklist on main', () => {
  const workflow = read('.github/workflows/pages.yml');
  assert.ok(workflow.includes('branches: [main]'));
  assert.ok(workflow.includes('- run: node --test tests/*.test.mjs'));
  assert.ok(workflow.includes('path: site'));
  const pathFilters = workflow.split('\n').filter(line => line.trim().startsWith('paths:'));
  if (pathFilters.length) {
    for (const file of ['README.md', 'docs/release-lessons.md', 'tests/release-lessons.test.mjs']) {
      assert.ok(pathFilters.every(line => line.includes(`'${file}'`)), `${file} missing from every path filter`);
    }
  }
});
