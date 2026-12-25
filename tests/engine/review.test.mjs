import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReview, backupDue, completeLesson, dueItems, dueOn, interleave, mastery, mixingStarted, olderObjectives,
  pickQuestions, recordAnswer, recordCard, strength, weakObjectives,
} from '../../site/js/core/review.js';
import { emptyProgress } from '../../site/js/core/store.js';
import { question } from '../helpers.mjs';

const at = (day, time = '10:00') => new Date(`${day}T${time}:00`);
const q = (n, objective = '1.1.1', extra = {}) => question(`Q-${objective}-0${n}`, objective, `Question ${objective} ${n}`, extra);
const answer = (progress, item, day, { right = true, confidence = 'sure', ...rest } = {}) =>
  recordAnswer(progress, { question: item, selected: right ? item.correct : ['b'], confidence, source: 'practice', ...rest }, at(day));

test('only a due review moves an item forward', () => {
  const first = applyReview(null, 'good', { today: '2026-12-01' });
  assert.deepEqual(first, { step: 0, due: '2026-12-02', last: '2026-12-01', lapses: 0 });
  assert.equal(applyReview(first, 'good', { today: '2026-12-01' }), first);
  assert.equal(applyReview(first, 'easy', { today: '2026-12-01' }), first);
  assert.equal(applyReview(first, 'good', { today: '2026-12-02' }).due, '2026-12-05');
  assert.equal(applyReview(first, 'good', { today: '2026-12-09' }).due, '2026-12-12');
});

test('"again" counts also when the item is not due, and a good answer the same day does not hide it', () => {
  const record = { step: 4, due: '2027-01-20', last: '2026-12-21', lapses: 0 };
  const again = applyReview(record, 'again', { today: '2026-12-25' });
  assert.deepEqual(again, { step: 0, due: '2026-12-26', last: '2026-12-25', lapses: 1 });
  assert.equal(applyReview(again, 'good', { today: '2026-12-25' }).due, '2026-12-26');
});

test('reviews come forward when an exam date is set later', () => {
  const record = { step: 4, due: '2027-01-24', last: '2026-12-25' };
  assert.equal(dueOn(record), '2027-01-24');
  assert.equal(dueOn(record, '2027-01-04'), '2026-12-30');
  assert.deepEqual(dueItems({ a: record }, '2026-12-30'), []);
  assert.deepEqual(dueItems({ a: record }, '2026-12-30', '2027-01-04'), ['a']);
});

test('a wrong answer opens a mistake and sends the question back to day 1', () => {
  const progress = emptyProgress();
  answer(progress, q(1), '2026-12-01', { right: false });
  assert.deepEqual(progress.mistakes['Q-1.1.1-01'], {
    objectiveId: '1.1.1', addedAt: at('2026-12-01').toISOString(), resolvedAt: null, kind: 'wrong', selected: ['b'],
  });
  assert.equal(progress.reviews['Q-1.1.1-01'].due, '2026-12-02');
  assert.deepEqual(progress.studyDays, ['2026-12-01']);
});

test('a multiple-response answer that is half right is wrong', () => {
  const progress = emptyProgress();
  const multi = q(1, '1.1.1', { type: 'multiple-response', correct: ['a', 'c'] });
  assert.equal(recordAnswer(progress, { question: multi, selected: ['a'], confidence: 'sure', source: 'practice' }).correct, false);
  assert.equal(recordAnswer(progress, { question: multi, selected: ['a', 'b', 'c'], confidence: 'sure', source: 'practice' }).correct, false);
  assert.equal(recordAnswer(progress, { question: multi, selected: ['c', 'a'], confidence: 'sure', source: 'practice' }).correct, true);
});

test('a correct guess is a mistake too', () => {
  const progress = emptyProgress();
  answer(progress, q(1), '2026-12-01', { confidence: 'guess' });
  assert.equal(progress.mistakes['Q-1.1.1-01'].kind, 'guess');
  assert.equal(strength(progress, '1.1.1'), 0);
});

test('a mistake is fixed by another question, or by the same one on a later day', () => {
  const progress = emptyProgress();
  const fixed = () => Boolean(progress.mistakes['Q-1.1.1-01'].resolvedAt);
  answer(progress, q(1), '2026-12-01', { right: false });
  answer(progress, q(1), '2026-12-01');
  assert.equal(fixed(), false, 'same question, same day');
  answer(progress, q(2), '2026-12-01', { retestOf: 'Q-1.1.1-01', confidence: 'guess' });
  assert.equal(fixed(), false, 'a guess');
  answer(progress, q(3), '2026-12-01');
  assert.equal(fixed(), false, 'another question that was not a retest');
  answer(progress, q(3), '2026-12-01', { retestOf: 'Q-1.1.1-01' });
  assert.equal(fixed(), true);
  answer(progress, q(1), '2026-12-02', { right: false });
  assert.equal(fixed(), false, 'wrong again opens it again');
  answer(progress, q(1), '2026-12-03');
  assert.equal(fixed(), true, 'same question, later day');
});

test('beyond questions leave no mistakes and no reviews; mock and diagnostic questions no reviews', () => {
  const progress = emptyProgress();
  answer(progress, q(1), '2026-12-01', { right: false, source: 'beyond' });
  assert.deepEqual([progress.mistakes, progress.reviews], [{}, {}]);
  answer(progress, question('M1-Q01', '1.1.1', 'Mock'), '2026-12-01', { right: false, source: 'mock', confidence: null });
  answer(progress, question('DG-01', '1.1.1', 'Diagnostic'), '2026-12-01', { source: 'diagnostic' });
  assert.deepEqual(Object.keys(progress.mistakes), ['M1-Q01']);
  assert.deepEqual(progress.reviews, {});
});

test('mastery through real answers: lesson, five strong answers, one of them a week later', () => {
  const progress = emptyProgress();
  completeLesson(progress, '1.1.1', at('2026-12-01'));
  for (let n = 1; n <= 5; n += 1) answer(progress, q(n), '2026-12-02');
  assert.equal(mastery(progress, '1.1.1').state, 'part');
  answer(progress, q(1), '2026-12-07');
  assert.equal(mastery(progress, '1.1.1').state, 'part');
  answer(progress, q(2), '2026-12-08');
  assert.equal(mastery(progress, '1.1.1').state, 'full');
  completeLesson(progress, '1.1.1', at('2026-12-08'));
  assert.equal(mastery(progress, '1.1.1').state, 'full', 'repeating the lesson keeps its first date');
  answer(progress, q(3), '2026-12-09', { confidence: 'guess' });
  assert.equal(mastery(progress, '1.1.1').state, 'part');
});

test('weak objectives come weakest first, and untested ones are not weak', () => {
  const progress = emptyProgress();
  answer(progress, q(1, '1.1.1'), '2026-12-01');
  answer(progress, q(1, '1.1.2'), '2026-12-01', { right: false });
  answer(progress, q(1, '1.1.3'), '2026-12-01', { right: false });
  answer(progress, q(2, '1.1.3'), '2026-12-01');
  assert.deepEqual(weakObjectives(progress, ['1.1.1', '1.1.2', '1.1.3', '1.1.4']).map((entry) => entry.id), ['1.1.2', '1.1.3']);
});

test('recall uses topics of an earlier day, but not topics seen only in the diagnostic', () => {
  const progress = emptyProgress();
  completeLesson(progress, '1.1.1', at('2026-12-01'));
  completeLesson(progress, '1.1.2', at('2026-12-02'));
  answer(progress, question('DG-01', '2.1.1', 'Diagnostic'), '2026-12-01', { source: 'diagnostic' });
  assert.deepEqual(olderObjectives(progress, '2026-12-01'), []);
  assert.deepEqual(olderObjectives(progress, '2026-12-02'), ['1.1.1']);
  assert.deepEqual(olderObjectives(progress, '2026-12-03'), ['1.1.1', '1.1.2']);
});

test('topics are mixed after the first week', () => {
  const progress = emptyProgress();
  assert.equal(mixingStarted(progress, '2026-12-08'), false);
  progress.studyDays = ['2026-12-03', '2026-12-01'];
  assert.equal(mixingStarted(progress, '2026-12-07'), false);
  assert.equal(mixingStarted(progress, '2026-12-08'), true);
});

test('interleave separates questions on the same objective', () => {
  const list = [q(1, '1.1.1'), q(2, '1.1.1'), q(1, '1.1.2'), q(2, '1.1.2')];
  const order = interleave(list).map((item) => item.objectiveIds[0]);
  assert.deepEqual(order, ['1.1.1', '1.1.2', '1.1.1', '1.1.2']);
  assert.equal(interleave([q(1), q(2)]).length, 2);
});

test('questions are picked in the order due, new, seen longest ago', () => {
  const progress = emptyProgress();
  const pool = [1, 2, 3, 4].map((n) => q(n));
  answer(progress, pool[0], '2026-12-01'); // due on the 2nd
  answer(progress, pool[1], '2026-12-05');
  answer(progress, pool[2], '2026-12-04');
  Object.assign(progress.reviews['Q-1.1.1-03'], { step: 4, due: '2027-01-03' });
  const ids = (count) => pickQuestions(pool, count, { progress, today: '2026-12-05' }).map((item) => item.id).sort();
  assert.deepEqual(ids(1), ['Q-1.1.1-01']);
  assert.deepEqual(ids(2), ['Q-1.1.1-01', 'Q-1.1.1-04']);
  assert.deepEqual(ids(3), ['Q-1.1.1-01', 'Q-1.1.1-03', 'Q-1.1.1-04']);
  assert.equal(ids(9).length, 4);
});

test('the backup reminder comes after 7 days, and not without new study', () => {
  const progress = emptyProgress();
  assert.equal(backupDue(progress, '2026-12-20'), false);
  recordCard(progress, 'F-1.1.1-01', 'good', at('2026-12-01'));
  assert.equal(backupDue(progress, '2026-12-07'), false);
  assert.equal(backupDue(progress, '2026-12-08'), true);
  progress.lastExportAt = at('2026-12-08').toISOString();
  assert.equal(backupDue(progress, '2026-12-20'), false, 'nothing new since the export');
  recordCard(progress, 'F-1.1.1-01', 'good', at('2026-12-10'));
  assert.equal(backupDue(progress, '2026-12-14'), false);
  assert.equal(backupDue(progress, '2026-12-15'), true);
});
