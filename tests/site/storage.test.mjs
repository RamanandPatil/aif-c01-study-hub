// Both study sites are on ramanandpatil.github.io, so they share one browser storage.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const site = new URL('../../site/', import.meta.url);
const read = (path) => readFile(new URL(path, site), 'utf8');

test('no code uses a storage name of the CLF-C02 site', async () => {
  const files = (await readdir(site, { recursive: true })).filter((path) => /\.(js|html|css|webmanifest|json)$/.test(path));
  assert.ok(files.length > 50);
  for (const path of files) assert.doesNotMatch(await read(path), /clfc02/i, path);
});

test('progress and the offline copy use names of this site only', async () => {
  assert.match(await read('js/core/store.js'), /STORAGE_KEY = 'aifc01\.progress'/);
  assert.match(await read('js/core/theme-init.js'), /'aifc01\.progress'/);
  const worker = await read('sw.js');
  assert.match(worker, /`aifc01-|'aifc01-/);
  // Old copies are deleted by prefix. Without the prefix check, this would delete the copy of the other site.
  assert.match(worker, /startsWith\('aifc01-'\)/);
});
