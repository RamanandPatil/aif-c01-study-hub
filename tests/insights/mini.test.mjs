import test from 'node:test';
import assert from 'node:assert/strict';
import { MINI_MINUTES, MINI_QUESTIONS, domainShares, newMini, pickMini, submitMini } from '../../site/js/core/mini.js';
import { mergeProgress } from '../../site/js/core/merge.js';
import { checkReadiness, firstAttempts } from '../../site/js/core/readiness.js';
import { createStore, emptyProgress, normalize } from '../../site/js/core/store.js';
import { mockTitle, reportHash } from '../../site/js/pages/mock.js';
import { memoryStorage, realFiles } from '../helpers.mjs';

const files = realFiles();
const { domains } = files['syllabus.json'];
const pool = Object.entries(files).filter(([name]) => name.startsWith('questions/')).flatMap(([, file]) => file.items).filter((q) => !q.retired);
const split = (questions) => [1, 2, 3, 4, 5].map((d) => questions.filter((q) => q.objectiveIds[0].startsWith(`${d}.`)).length);
const start = new Date('2027-01-10T10:00:00.000Z');
const later = (minutes) => new Date(start.getTime() + minutes * 60_000);
const seen = (questions, day) => questions.map((q) => ({ itemId: q.id, objectiveId: q.objectiveIds[0], source: 'practice', correct: true, confidence: 'sure', at: `2027-01-0${day}T10:00:00.000Z` }));

/** Progress with a running mini-mock: the first `right` answers correct, one wrong, the rest blank. */
function running(right) {
  const progress = emptyProgress();
  const questions = pickMini(pool, domains, []);
  progress.miniInProgress = newMini(questions, [], start);
  questions.forEach((q, i) => {
    if (i < right) progress.miniInProgress.answers[q.id] = [...q.correct];
    else if (i === right) progress.miniInProgress.answers[q.id] = [q.options.find((o) => !q.correct.includes(o.id)).id];
  });
  return { progress, questions };
}
const submit = ({ progress, questions }, at = later(20)) => submitMini(progress, start.toISOString(), questions, at);

test('the split and the speed are those of the exam', () => {
  assert.deepEqual(domainShares(domains), { 1: 4, 2: 5, 3: 5, 4: 3, 5: 3 });
  assert.equal(Object.values(domainShares(domains, 65)).reduce((a, b) => a + b), 65);
  assert.ok(Math.abs(MINI_MINUTES / MINI_QUESTIONS - 90 / 65) < 0.02);
  const questions = pickMini(pool, domains, []);
  assert.deepEqual(split(questions), [4, 5, 5, 3, 3]);
  assert.equal(new Set(questions.map((q) => q.id)).size, 20);
});

test('new questions come first, then the ones seen longest ago', () => {
  const d1 = pool.filter((q) => q.objectiveIds[0].startsWith('1.'));
  const picked = pickMini(pool, domains, [...seen(d1.slice(2, 4), 1), ...seen(d1.slice(4), 5), ...seen(d1.slice(2, 3), 6)]);
  const ids = picked.map((q) => q.id);
  for (const q of [d1[0], d1[1], d1[3]]) assert.ok(ids.includes(q.id), 'two new ones and the oldest');
  assert.ok(!ids.includes(d1[2].id), 'seen again later');
  assert.deepEqual(split(picked), [4, 5, 5, 3, 3]);
  assert.equal(newMini(picked, seen(d1.slice(2), 1)).seenBefore, 2);
});

test('submit: score, mistakes and reviews, but never a mock for readiness', () => {
  const run = running(15);
  const result = submit(run);
  const { progress } = run;
  assert.deepEqual([result.correct, result.total, result.percent, result.timedOut, result.seenBefore], [15, 20, 75, false, 0]);
  assert.deepEqual([progress.miniInProgress, progress.minis.length, progress.mocks.length], [null, 1, 0]);
  assert.equal(progress.attempts.length, 20);
  assert.ok(progress.attempts.every((a) => a.source === 'practice' && a.confidence === null));
  assert.equal(Object.keys(progress.mistakes).length, 5);
  assert.equal(Object.keys(progress.reviews).length, 20);
  assert.deepEqual(firstAttempts(progress.mocks), []);
  assert.equal(checkReadiness({ progress, objectiveIds: ['1.1.1'], changes: [] }).gates[0].detail, '0 of 3 mocks taken.');
  assert.deepEqual([mockTitle(result.mockId), reportHash(result)], ['Mini-mock', `#/mock/mini/${start.getTime()}`]);
  assert.equal(submit(run), null, 'a second tab cannot save it again');
});

test('time out: it ends at 28 minutes, also when I come back days later', () => {
  const result = submit(running(3), later(5000));
  assert.deepEqual([result.timedOut, result.submittedAt], [true, later(28).toISOString()]);
});

test('version 5 progress and backups get the mini-mock and lose nothing', () => {
  const { minis, miniInProgress, ...five } = { ...emptyProgress(), version: 5, notes: { 1.1: 'mine' }, attempts: seen(pool.slice(0, 3), 1) };
  const after = normalize(five);
  assert.deepEqual([after.minis, after.miniInProgress, after.version >= 6], [[], null, true]);
  assert.deepEqual({ ...after, version: 5 }, { ...five, minis: [], miniInProgress: null });
});

test('export and import keep it, a damaged running one is dropped, and a damaged result is refused', () => {
  const run = running(10);
  assert.deepEqual(normalize(structuredClone(run.progress)), run.progress);
  assert.equal(normalize({ ...run.progress, miniInProgress: { ...run.progress.miniInProgress, minutes: 0 } }).miniInProgress, null);
  submit(run);
  const store = createStore(memoryStorage());
  assert.equal(store.importText(JSON.stringify(run.progress)), true);
  assert.deepEqual(store.get().minis, run.progress.minis);
  for (const bad of [{ percent: 'x' }, { startedAt: undefined }, { answers: { a: 1 } }]) {
    assert.throws(() => normalize({ ...run.progress, minis: [{ ...run.progress.minis[0], ...bad }] }), /damaged/);
  }
});

test('combining two devices keeps every result once, and ends one that the other device finished', () => {
  const run = running(10);
  const before = structuredClone(run.progress);
  submit(run);
  const both = mergeProgress(before, run.progress);
  assert.deepEqual([both.miniInProgress, both.minis.length], [null, 1]);
  assert.deepEqual(mergeProgress(run.progress, run.progress).minis, run.progress.minis);
  assert.equal(mergeProgress(before, emptyProgress()).miniInProgress.startedAt, start.toISOString());
  assert.equal(mergeProgress(emptyProgress(), before).miniInProgress, null, 'a running one is not copied');
});
