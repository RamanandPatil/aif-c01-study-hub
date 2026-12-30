import test from 'node:test';
import assert from 'node:assert/strict';
import { beforeAndNow, confidenceReport, domainTestScore, firstAnswers, firstAnswersByDomain, newQuestions, sureButWrong } from '../../site/js/core/insight.js';
import { emptyProgress } from '../../site/js/core/store.js';
import { newAndRepeated } from '../../site/js/pages/progress.js';

const at = (day, minute = 0) => `2027-01-${String(day).padStart(2, '0')}T10:${String(minute).padStart(2, '0')}:00.000Z`;
const answer = (itemId, day, correct = true, confidence = 'sure', source = 'practice') =>
  ({ itemId, objectiveId: itemId.match(/\d\.\d\.\d/)[0], at: at(day), correct, confidence, source });
const many = (n, right, confidence) => Array.from({ length: n }, (_, i) => answer(`Q-1.1.1-${confidence}${i}`, 5, i < right, confidence));

test('only the first answer to a question counts, whatever the order in the file', () => {
  const list = [answer('Q-1.1.1-01', 6, true), answer('Q-1.1.1-01', 5, false), answer('Q-4.1.1-01', 5), answer('Q-2.1.1-01', 5, true, 'sure', 'beyond')];
  assert.deepEqual(firstAnswers(list).map(({ itemId, correct }) => [itemId, correct]), [['Q-1.1.1-01', false], ['Q-4.1.1-01', true]]);
  assert.deepEqual(firstAnswersByDomain(list), { 1: { correct: 0, total: 1, percent: 0 }, 4: { correct: 1, total: 1, percent: 100 } });
  assert.deepEqual(newQuestions(list, ['Q-1.1.1-01', 'Q-4.1.1-01']), ['Q-4.1.1-01']);
});

test('new and repeated questions have their own weekly score', () => {
  const { fresh, repeated } = newAndRepeated([answer('Q-1.1.1-01', 5, false), answer('Q-1.1.1-02', 6), answer('Q-1.1.1-01', 7), answer('Q-1.1.1-02', 12)]);
  assert.deepEqual(fresh.map(({ week, percent }) => [week, percent]), [['2027-01-04', 50]]);
  assert.deepEqual(repeated.map(({ week, percent }) => [week, percent]), [['2027-01-04', 100], ['2027-01-11', 100]]);
});

test('the confidence report judges only with enough answers', () => {
  assert.deepEqual(confidenceReport([]).verdicts, []);
  assert.deepEqual(confidenceReport(many(19, 5, 'sure')).verdicts, []);
  assert.match(confidenceReport(many(20, 18, 'sure')).verdicts[0], /trust it/);
  assert.match(confidenceReport(many(20, 14, 'sure')).verdicts[0], /about 3 in 10/);
  assert.match(confidenceReport(many(20, 16, 'unsure')).verdicts[0], /more than you think/);
  assert.deepEqual(confidenceReport(many(20, 15, 'unsure')).verdicts, []);
  assert.deepEqual(confidenceReport([...many(4, 1, 'guess'), answer('M1-1.1.1', 5, false, null, 'mock')]).levels.guess, { correct: 1, total: 4, percent: 25 });
});

test('sure but wrong: open mistakes only, each question one time, most first', () => {
  const progress = emptyProgress();
  progress.attempts = [answer('Q-1.1.1-01', 5, false), answer('Q-1.1.1-01', 6, false), answer('Q-1.1.2-01', 7, false), answer('Q-1.1.2-02', 7, false),
    answer('Q-1.1.3-01', 8, false), answer('Q-1.2.1-01', 8, false, 'unsure'), answer('Q-1.9.9-01', 8, false)];
  for (const { itemId, objectiveId } of progress.attempts) progress.mistakes[itemId] = { objectiveId, addedAt: at(5), resolvedAt: null };
  progress.mistakes['Q-1.1.3-01'].resolvedAt = at(9);
  assert.deepEqual(sureButWrong(progress, ['1.1.1', '1.1.2', '1.1.3', '1.2.1']), [{ id: '1.1.2', count: 2 }, { id: '1.1.1', count: 1 }]);
});

test('before and now: the diagnostic against the last 20 new answers after it', () => {
  const progress = emptyProgress();
  progress.diagnostic = { completedAt: at(4), byDomain: { 1: { correct: 2, total: 5, percent: 40 } } };
  progress.attempts = [answer('DG-1.1.1', 4, false, 'sure', 'diagnostic'), ...many(9, 9, 'sure')];
  assert.deepEqual(beforeAndNow(progress, [1, 2]), [{ domain: 1, before: { correct: 2, total: 5, percent: 40 }, now: null }, { domain: 2, before: null, now: null }]);
  progress.attempts.push(...many(20, 15, 'unsure').map((entry) => ({ ...entry, at: at(6) })));
  assert.deepEqual(beforeAndNow(progress, [1])[0].now, { correct: 15, total: 20, percent: 75 });
});

test('a domain test: the first try is the score, a repeat is only the last one', () => {
  const tried = (id, day, correct, source = 'domain-test') => ({ itemId: id, objectiveId: '1.1.1', at: at(day), correct, confidence: 'sure', source });
  const first = [tried('T1-Q01', 5, false), tried('T1-Q02', 5, true)];
  assert.equal(domainTestScore([], 1), null);
  assert.equal(domainTestScore(first, 2), null, 'another domain');
  assert.equal(domainTestScore([tried('T1-Q01', 5, true, 'practice')], 1), null, 'a retest is not a try');
  assert.deepEqual(domainTestScore([tried('T1-Q01', 9, true), tried('T1-Q02', 9, true), ...first, tried('T1-Q01', 6, true, 'practice')], 1), {
    first: { correct: 1, total: 2, percent: 50 }, last: { correct: 2, total: 2, percent: 100 }, tries: 2, at: at(5),
  });
});
