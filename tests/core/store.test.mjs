import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressError, STORAGE_KEY, VERSION, createStore, emptyProgress, isMarkedBackup, normalize } from '../../site/js/core/store.js';
import { memoryStorage } from '../helpers.mjs';

test('saves changes and reads them after a reload', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  assert.equal(store.problem, null);
  assert.equal(store.update((p) => { p.notes['1.1'] = 'my note'; }), true);
  assert.equal(createStore(storage).get().notes['1.1'], 'my note');
});

test('a failed change leaves the old progress as it was', () => {
  const store = createStore(memoryStorage());
  assert.throws(() => store.update((p) => { p.notes.x = 'half'; throw new Error('stop'); }));
  assert.deepEqual(store.get().notes, {});
});

test('listeners run until they are removed', () => {
  const store = createStore(memoryStorage());
  let calls = 0;
  const stop = store.subscribe(() => { calls += 1; });
  store.update(() => {});
  stop();
  store.update(() => {});
  assert.equal(calls, 1);
});

test('export then import moves progress to another browser', () => {
  const phone = createStore(memoryStorage());
  phone.update((p) => { p.lessons['1.1.1'] = { completedAt: '2026-12-25T10:00:00.000Z' }; });
  const text = phone.exportText();
  assert.ok(phone.get().lastExportAt);
  const laptop = createStore(memoryStorage());
  laptop.importText(text);
  assert.deepEqual(laptop.get(), phone.get());
});

test('a bad import changes nothing', () => {
  const store = createStore(memoryStorage());
  store.update((p) => { p.notes['1.1'] = 'keep me'; });
  for (const text of ['not json', '[]', '{}', '{"version":0}', '{"version":1,"attempts":{}}', '{"version":1,"settings":[]}', `{"version":${VERSION + 1}}`]) {
    assert.throws(() => store.importText(text), ProgressError, text);
  }
  assert.equal(store.get().notes['1.1'], 'keep me');
});

test('missing fields get defaults and unknown fields stay', () => {
  const result = normalize({ version: 1, settings: { theme: 'dark' }, future: 1 });
  assert.deepEqual(result.settings, { examDate: null, weeklyHours: null, theme: 'dark' });
  assert.deepEqual(result.attempts, []);
  assert.equal(result.future, 1);
});

test('old progress is upgraded one version at a time', () => {
  const steps = {
    1: (old) => ({ ...old, trail: ['1 to 2'] }),
    2: (old) => ({ ...old, trail: [...old.trail, '2 to 3'] }),
  };
  const result = normalize({ ...emptyProgress(), version: 1 }, steps, 3);
  assert.equal(result.version, 3);
  assert.deepEqual(result.trail, ['1 to 2', '2 to 3']);
});

test('damaged progress is kept aside and the user is told', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{"version":1,' });
  const store = createStore(storage);
  assert.match(store.problem, /could not be read/);
  assert.equal(storage.getItem(`${STORAGE_KEY}.damaged`), '{"version":1,');
  assert.deepEqual(store.get(), emptyProgress());
});

test('progress from a newer version is never written over', () => {
  const saved = JSON.stringify({ version: VERSION + 1, notes: { a: 'b' } });
  const storage = memoryStorage({ [STORAGE_KEY]: saved });
  const store = createStore(storage);
  assert.match(store.problem, /newer version/);
  assert.equal(store.update((p) => { p.notes = {}; }), false);
  assert.equal(storage.getItem(STORAGE_KEY), saved);
});

test('works without storage, and says so', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  for (const storage of [null, blocked]) {
    const store = createStore(storage);
    assert.match(store.problem, /blocks saving/);
    assert.equal(store.update((p) => { p.notes.a = 'b'; }), false);
    assert.equal(store.get().notes.a, 'b');
  }
});

test('a backup of another study site is refused, and changes nothing', () => {
  const store = createStore(memoryStorage());
  store.update((p) => { p.notes['1.1'] = 'keep me'; });
  const lesson = { completedAt: '2026-12-25T10:00:00.000Z' };
  const other = (extra) => JSON.stringify({ ...emptyProgress(), ...extra });
  for (const text of [
    other({ exam: 'CLF-C02' }), other({ exam: 'CLF-C02', version: 99 }), other({ lessons: { '1.1.1': lesson, '3.8.1': lesson } }), other({ lessons: { '1.4.1': lesson } }),
    other({ attempts: [{ itemId: 'Q-4.3.1-01', objectiveId: '4.3.1', correct: true, at: lesson.completedAt }] }),
    other({ mistakes: { 'Q-2.4.1-01': { objectiveId: '2.4.1', addedAt: lesson.completedAt, resolvedAt: null } } }),
  ]) assert.throws(() => store.importText(text), /another study site/);
  assert.equal(store.get().notes['1.1'], 'keep me');
});

test('a backup says which exam it is for, and the saved progress does not', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  const text = store.exportText();
  assert.equal(isMarkedBackup(text), true);
  assert.equal(isMarkedBackup(JSON.stringify(emptyProgress())), false, 'an older backup can still be imported, with a warning');
  store.importText(text);
  assert.equal('exam' in JSON.parse(storage.getItem(STORAGE_KEY)), false);
});
