import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const docs = new URL('../../docs/algorithmic/', import.meta.url);
const read = file => readFileSync(new URL(file, docs), 'utf8');

test('first wave has 16 unique, linked assignments and five role profiles', () => {
  const links = [...read('TASKS.md').matchAll(/\[(ALG-\d{3})\]\((https:\/\/github\.com\/dreamkinRU\/drmPhotoStudio\/issues\/\d+)\) \| (MANAGER|W-0[1-4]) \|/g)];
  const first = links.filter(([,id]) => Number(id.slice(4)) <= 16);
  assert.equal(first.length, 16);
  assert.equal(new Set(first.map(m => m[2])).size, 16);
  assert.equal(new Set(first.map(m => m[3])).size, 5);
  for (const [i, [, id, url, role]] of first.entries()) {
    assert.equal(id, 'ALG-' + String(i+1).padStart(3, '0'));
    assert.ok(read('roles/' + role + '.md').includes('[' + id + '](' + url + ')'));
  }
  for (const [, path] of read('HANDOFF.md').matchAll(/\]\(([^):]+\.md)\)/g)) {
    assert.ok(existsSync(new URL(path, docs)), path);
  }
});
