import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('sw.js precaches all app assets with relative paths and kurs-v1 cache', () => {
  const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(swSource, /const CACHE_NAME = 'kurs-v1';/);

  const match = swSource.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
  assert.ok(match, 'PRECACHE_URLS array must exist in sw.js');

  const urls = Array.from(match[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(urls.includes('./'), 'Must precache ./');
  assert.ok(urls.includes('./index.html'), 'Must precache ./index.html');
  assert.ok(urls.includes('./js/core/store.js'), 'Must precache store.js');

  for (const rel of urls) {
    assert.ok(rel.startsWith('./'), `Path must be relative: ${rel}`);
    if (rel === './') continue;
    const fullPath = path.join(ROOT, rel.slice(2));
    assert.ok(fs.existsSync(fullPath), `Precached file missing on disk: ${rel}`);
  }
});
