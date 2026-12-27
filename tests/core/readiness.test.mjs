import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReadiness } from '../../site/js/core/readiness.js';
import { emptyProgress } from '../../site/js/core/store.js';

const mock = (n, day, overall = 92, domain = 90) => ({
  mockId: `mock-${n}`, submittedAt: `2026-12-${day}T10:00:00.000Z`, total: 65, percent: overall,
  byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { correct: domain, total: 100, percent: domain }])),
});

function readyProgress() {
  const progress = emptyProgress();
  progress.settings.examDate = '2027-01-20';
  progress.lessons['1.1.1'] = { completedAt: '2026-12-01T10:00:00.000Z' };
  progress.attempts = [{ itemId: 'Q-1.1.1-01', objectiveId: '1.1.1', source: 'practice', correct: true, confidence: 'sure', at: '2026-12-02T10:00:00.000Z' }];
  progress.mocks = [mock(1, 10), mock(2, 12), mock(3, 14)];
  progress.outsideExamPassedAt = '2026-12-15T10:00:00.000Z';
  return progress;
}
const check = (progress, changes = [], objectiveIds = ['1.1.1']) => checkReadiness({ progress, objectiveIds, changes });
const failed = (result) => result.gates.filter((gate) => !gate.passed).map((gate) => gate.id);

test('ready when every gate passes', () => {
  const result = check(readyProgress());
  assert.deepEqual(failed(result), []);
  assert.equal(result.ready, true);
});

test('a new learner is not ready, and sees why', () => {
  const result = check(emptyProgress());
  assert.equal(result.ready, false);
  assert.deepEqual(failed(result), ['mocks', 'domains', 'coverage', 'outside']);
});

/** Correct answers of 9 in Domain 4, for each of the 3 mocks. */
const d4 = (...correct) => (progress) => correct.forEach((n, i) => { progress.mocks[i].byDomain[4] = { correct: n, total: 9, percent: 0 }; });
const cases = [
  ['only two mocks', (p) => p.mocks.pop(), ['mocks', 'domains']],
  ['last mock below 90%', (p) => { p.mocks[2].percent = 89.2; }, ['mocks']],
  ['2 mistakes of 9 in one mock, none in the others', d4(9, 7, 9), []],
  ['4 mistakes of 27 in a domain', d4(9, 7, 7), []],
  ['5 mistakes of 27 in a domain', d4(8, 7, 7), ['domains']],
  ['a mock without domain results', (p) => { delete p.mocks[1].byDomain; }, ['domains']],
  ['a domain without a count', (p) => { p.mocks[1].byDomain[4] = { percent: 100 }; }, ['domains']],
  ['a second attempt does not count', (p) => { p.mocks[2] = mock(1, 16); }, ['mocks', 'domains']],
  ['a repeat does not repair a poor first attempt', (p) => { p.mocks[2].percent = 70; p.mocks.push(mock(3, 18)); }, ['mocks']],
  ['an old failure is fine after three good mocks', (p) => p.mocks.unshift(mock(4, '08', 60, 60)), []],
  ['a failure after three good mocks breaks the row', (p) => p.mocks.push(mock(4, 20, 60, 90)), ['mocks']],
  ['open mistake', (p) => { p.mistakes['Q-1.1.1-01'] = { objectiveId: '1.1.1', resolvedAt: null }; }, ['mistakes']],
  ['open mistake on an objective that AWS removed', (p) => { p.mistakes['Q-1.9.9-01'] = { objectiveId: '1.9.9', resolvedAt: null }; }, []],
  ['fixed mistake', (p) => { p.mistakes['Q-1.1.1-01'] = { objectiveId: '1.1.1', resolvedAt: '2026-12-20T10:00:00.000Z' }; }, []],
  ['no outside exam', (p) => { p.outsideExamPassedAt = null; }, ['outside']],
  ['lesson not finished', (p) => { p.lessons = {}; }, ['coverage']],
  ['objective never tested', (p) => { p.attempts = []; }, ['coverage']],
];
for (const [name, change, expected] of cases) {
  test(name, () => {
    const progress = readyProgress();
    change(progress);
    assert.deepEqual(failed(check(progress)), expected);
  });
}

test('the domain check names each weak domain with its numbers', () => {
  const gate = (change) => {
    const progress = readyProgress();
    change(progress);
    return check(progress).gates.find(({ id }) => id === 'domains');
  };
  assert.deepEqual(gate(d4(8, 7, 7)).missing, ['D4: 81.4% (22 of 27)']);
  assert.equal(gate(d4(8, 7, 7)).detail, 'Below 85%: D4: 81.4% (22 of 27).');
  assert.equal(gate((p) => { p.mocks = [mock(1, 10, 92, 80)]; p.mocks[0].byDomain = { ...p.mocks[0].byDomain, 1: { correct: 9, total: 9, percent: 100 } }; }).detail,
    '1 of 3 mocks taken. Below 85% so far: D2: 80% (80 of 100); D3: 80% (80 of 100); D4: 80% (80 of 100); D5: 80% (80 of 100).');
  assert.deepEqual(gate((p) => { delete p.mocks[1].byDomain[4]; }).missing, ['D4: no saved result in Mock exam 2']);
  assert.equal(gate((p) => { p.mocks = []; }).detail, '0 of 3 mocks taken.');
});

test('only unread exam changes that can reach the exam date block', () => {
  const change = (overrides) => [{ id: 'CHG-1', kind: 'exam', effectiveDate: '2027-01-10', ...overrides }];
  assert.deepEqual(failed(check(readyProgress(), change({}))), ['changes']);
  assert.deepEqual(failed(check(readyProgress(), change({ effectiveDate: null }))), ['changes']);
  assert.deepEqual(failed(check(readyProgress(), change({ effectiveDate: '2027-03-01' }))), []);
  assert.deepEqual(failed(check(readyProgress(), change({ kind: 'content' }))), []);
  const read = readyProgress();
  read.readChanges = ['CHG-1'];
  assert.deepEqual(failed(check(read, change({}))), []);
});

test('an empty syllabus is never ready', () => {
  assert.equal(check(readyProgress(), [], []).ready, false);
});
