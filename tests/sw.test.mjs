import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('sw.js uses kurs-v2 cache, notifies clients on update, and precaches existing relative assets', () => {
  const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(swSource, /const CACHE_NAME = 'kurs-v2';/);
  assert.match(swSource, /self\.skipWaiting\(\)/);
  assert.match(swSource, /self\.clients\.claim\(\)/);
  assert.match(swSource, /type:\s*'updated'/);

  const match = swSource.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
  assert.ok(match, 'PRECACHE_URLS array must exist in sw.js');

  const urls = Array.from(match[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(urls.includes('./'), 'Must precache ./');
  assert.ok(urls.includes('./index.html'), 'Must precache ./index.html');
  assert.ok(urls.includes('./js/core/store.js'), 'Must precache store.js');
  assert.ok(urls.includes('./js/data/canteen.js'), 'Must precache canteen.js');
  assert.ok(urls.includes('./js/data/fallbacks.js'), 'Must precache fallbacks.js');

  for (const rel of urls) {
    assert.ok(rel.startsWith('./'), `Path must be relative: ${rel}`);
    if (rel === './') continue;
    const fullPath = path.join(ROOT, rel.slice(2));
    assert.ok(fs.existsSync(fullPath), `Precached file missing on disk: ${rel}`);
  }
});
