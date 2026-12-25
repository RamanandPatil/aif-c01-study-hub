import test from 'node:test';
import assert from 'node:assert/strict';
import { isCorrect, percent, scoreQuestions, shuffle } from '../../site/js/core/scoring.js';

const multi = { id: 'x', correct: ['a', 'c'], objectiveIds: ['2.1.1'] };

test('multiple response is all or nothing', () => {
  assert.equal(isCorrect(multi, ['c', 'a']), true);
  assert.equal(isCorrect(multi, ['a']), false);
  assert.equal(isCorrect(multi, ['a', 'b']), false);
  assert.equal(isCorrect(multi, ['a', 'b', 'c']), false);
  assert.equal(isCorrect(multi, ['a', 'a']), false);
});

test('a blank is wrong', () => {
  assert.equal(isCorrect(multi, undefined), false);
  assert.equal(isCorrect(multi, []), false);
});

test('percent never rounds up across a pass line', () => {
  assert.equal(percent(58, 65), 89.2);
  assert.equal(percent(8999, 10000), 89.9);
  assert.equal(percent(0, 0), 0);
  assert.equal(percent(65, 65), 100);
});

test('scores by the domain of the main objective', () => {
  const questions = [multi, { id: 'y', correct: ['b'], objectiveIds: ['1.1.1', '2.1.1'] }, { id: 'z', correct: ['b'], objectiveIds: ['1.2.1'] }];
  const score = scoreQuestions(questions, { x: ['a', 'c'], y: ['b'] });
  assert.equal(score.correct, 2);
  assert.equal(score.percent, 66.6);
  assert.deepEqual(score.byDomain[1], { correct: 1, total: 2, percent: 50 });
  assert.deepEqual(score.byDomain[2], { correct: 1, total: 1, percent: 100 });
  assert.deepEqual(score.results, { x: true, y: true, z: false });
});

test('shuffle keeps every item and does not change the input', () => {
  const list = [1, 2, 3, 4, 5];
  const mixed = shuffle(list, () => 0);
  assert.deepEqual(list, [1, 2, 3, 4, 5]);
  assert.notDeepEqual(mixed, list);
  assert.deepEqual([...mixed].sort(), list);
});
