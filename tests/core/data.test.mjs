import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DataError, active, clearDataCache, indexSyllabus, loadLessons, loadServices } from '../../site/js/core/data.js';
import { realFiles } from '../helpers.mjs';

const realFetch = globalThis.fetch;
let calls;
const reply = (body, status = 200) => {
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response(body, { status }); };
};
beforeEach(() => { calls = []; clearDataCache(); });
afterEach(() => { globalThis.fetch = realFetch; });

test('loads one file for one task, and only once', async () => {
  reply('{"items":[]}');
  await loadLessons('1.1');
  await loadLessons('1.1');
  assert.equal(calls.length, 1);
  assert.match(calls[0], /site\/data\/lessons\/1\.1\.json$/);
});

for (const [name, setup, kind] of [
  ['404', () => reply('', 404), 'missing'],
  ['500', () => reply('', 500), 'network'],
  ['broken JSON', () => reply('{"items":['), 'broken'],
  ['wrong structure', () => reply('{}'), 'broken'],
  ['null', () => reply('null'), 'broken'],
  ['offline', () => { globalThis.fetch = async () => { throw new TypeError('offline'); }; }, 'network'],
]) {
  test(`${name} gives a clear "${kind}" error, and a second try can work`, async () => {
    setup();
    await assert.rejects(loadServices(), (error) => error instanceof DataError && error.kind === kind && error.userMessage.includes('data/services.json'));
    reply('{"items":[]}');
    assert.deepEqual(await loadServices(), { items: [] });
  });
}

test('indexSyllabus finds tasks and objectives', () => {
  const index = indexSyllabus(realFiles()['syllabus.json']);
  assert.equal(index.objectives.length, 69);
  assert.deepEqual([index.objective('4.1.7').taskId, index.objective('4.1.7').domainId], ['4.1', 'D4']);
  assert.equal(index.objective('9.9.9'), null);
});

test('active leaves out retired items', () => {
  assert.deepEqual(active([{ id: 'a' }, { id: 'b', retired: true }]), [{ id: 'a' }]);
});
