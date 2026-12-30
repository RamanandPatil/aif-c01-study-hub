import test from 'node:test';
import assert from 'node:assert/strict';
import { beforeAndNow, confidenceReport, firstAnswers, sureLevel } from '../../site/js/core/insights.js';
import { emptyProgress } from '../../site/js/core/store.js';
import { progressText } from '../../site/js/pages/today.js';
import { realFiles } from '../helpers.mjs';

const syllabus = realFiles()['syllabus.json'];
const tasks = syllabus.domains.flatMap((domain) => domain.tasks);
let clock = 0;
/** `n` answers to different questions, each one minute after the last. */
const answers = (n, objectiveId, extra = {}) => Array.from({ length: n }, () => {
  clock += 1;
  return { itemId: `Q-${objectiveId}-${clock}`, objectiveId, source: 'practice', correct: true, confidence: 'sure', at: new Date(Date.UTC(2027, 0, 10, 0, clock)).toISOString(), ...extra };
});
const wrong = { correct: false };
const score = (correct, total) => ({ correct, total, percent: Math.floor((correct / total) * 1000) / 10 });

test('confidence: tasks where Sure was wrong come first, most often on top', () => {
  const report = confidenceReport([
    ...answers(6, '1.1.1'),
    ...answers(9, '1.2.1'), ...answers(1, '1.2.1', wrong),
    ...answers(3, '2.1.1'), ...answers(2, '2.1.2', wrong), ...answers(1, '2.1.1', wrong),
    ...answers(1, '5.2.1', wrong),
    ...answers(4, '3.1.1', { confidence: 'unsure' }), ...answers(2, '3.1.1', { confidence: 'guess', ...wrong }),
  ], tasks);
  assert.deepEqual(report.tasks.map(({ id, level, wrong: n }) => [id, level, n]), [
    ['2.1', 'over', 3], ['5.2', 'few', 1], ['1.2', 'trust', 1], ['1.1', 'trust', 0], ['3.1', 'few', 0],
  ]);
  assert.deepEqual(report.tasks[0].objectives, [['2.1.2', 2], ['2.1.1', 1]]);
  assert.deepEqual([report.sure, report.unsure, report.guess, report.total], [score(18, 23), score(4, 4), score(0, 2), 29]);
});

test('confidence: levels change exactly at 5 answers, 80% and 90%', () => {
  assert.deepEqual([score(4, 4), score(5, 5), score(9, 10), score(8, 9), score(8, 10), score(7, 9)].map(sureLevel), ['few', 'trust', 'trust', 'check', 'check', 'over']);
});

test('confidence: old answers, mocks, Beyond and removed objectives do not count', () => {
  const report = confidenceReport([
    ...answers(10, '1.1.1', wrong), ...answers(30, '1.1.1'),
    ...answers(5, '1.2.1', { source: 'mock', confidence: null }), ...answers(5, '1.3.1', { source: 'beyond' }), ...answers(5, '1.9.1'), ...answers(1, '1.3.1', { confidence: undefined }),
  ].reverse(), tasks);
  assert.deepEqual(report.tasks.map(({ id, sure }) => [id, sure]), [['1.1', score(30, 30)]], 'the 10 old mistakes left the report');
  assert.equal(confidenceReport([], tasks).total, 0);
});

const diagnostic = {
  completedAt: '2027-01-09T10:00:00.000Z', correct: 8, total: 20, percent: 40,
  byDomain: { 1: score(2, 4), 2: score(2, 5), 3: score(2, 5), 4: score(1, 3), 5: score(3, 3) },
};
const progressWith = (attempts, start = diagnostic) => ({ ...emptyProgress(), attempts, diagnostic: start });

test('before and now: first answers only, and the last 20 of each domain', () => {
  const repeated = answers(1, '1.1.1', { ...wrong, itemId: 'Q-1.1.1-01' });
  const attempts = [
    ...repeated, ...answers(5, '1.1.1', { itemId: 'Q-1.1.1-01' }), // the same question again, now right
    ...answers(9, '1.1.2'),
    ...answers(9, '1.1.2', { source: 'check' }), ...answers(3, '1.1.2', { source: 'diagnostic' }), ...answers(3, '1.1.2', { source: 'beyond' }),
    ...answers(5, '2.1.1', wrong), ...answers(20, '2.1.1', { source: 'mock' }),
    ...answers(9, '3.1.1'),
    ...answers(10, '5.1.1', { at: '2027-01-08T10:00:00.000Z' }), // before the diagnostic
  ];
  const { domains, before, now } = beforeAndNow(progressWith(attempts), syllabus.domains);
  assert.deepEqual(domains.map((d) => [d.now.correct, d.now.total, d.enough, d.change]), [
    [9, 10, true, 40], [20, 20, true, 60], [9, 9, false, null], [0, 0, false, null], [0, 0, false, null],
  ]);
  assert.deepEqual([before, now], [40, null], 'no total before every domain has enough answers');
  assert.equal(firstAnswers(attempts).find(({ itemId }) => itemId === 'Q-1.1.1-01').correct, false);
});

test('before and now: the total is weighted like the exam', () => {
  const attempts = [1, 2, 3, 4, 5].flatMap((domain) => [...answers(10, `${domain}.1.1`, domain === 3 ? wrong : {})]);
  assert.equal(beforeAndNow(progressWith(attempts), syllabus.domains).now, 72, 'all but Domain 3, which is 28%');
  const without = beforeAndNow(progressWith(attempts, null), syllabus.domains);
  assert.deepEqual([without.before, without.now, without.domains[0].change], [null, 72, null]);
});

test('Copy progress for Claude names the tasks where Sure was wrong', () => {
  const progress = progressWith([...answers(3, '2.1.1'), ...answers(1, '2.1.2', wrong)]);
  const text = progressText({ progress, syllabus });
  assert.match(text, /Sure, but wrong \(1 of 4 recent "Sure" answers\)\n- 2\.1 [^\n]+: 1 of 4 \(2\.1\.2\)/);
  assert.match(text, /D2 [^\n]+recent answers to new questions 3 of 4/);
});
