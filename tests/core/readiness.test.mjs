import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReadiness } from '../../site/js/core/readiness.js';
import { emptyProgress } from '../../site/js/core/store.js';

const mock = (n, day, overall = 92, domain = 90) => ({
  mockId: `mock-${n}`, submittedAt: `2026-12-${day}T10:00:00.000Z`, total: 65, percent: overall,
  byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { correct: domain, total: 100, percent: domain }])),
});

const IDS = [1, 2, 3, 4, 5].map((domain) => `${domain}.1.1`);
function readyProgress() {
  const progress = emptyProgress();
  progress.settings.examDate = '2027-01-20';
  for (const id of IDS) progress.lessons[id] = { completedAt: '2026-12-01T10:00:00.000Z' };
  progress.attempts = IDS.map((id) => ({ itemId: `Q-${id}-01`, objectiveId: id, source: 'practice', correct: true, confidence: 'sure', at: '2026-12-02T10:00:00.000Z' }));
  progress.mocks = [mock(1, 10), mock(2, 12), mock(3, 14)];
  progress.outsideExamPassedAt = '2026-12-15T10:00:00.000Z';
  return progress;
}
const check = (progress, changes = [], objectiveIds = IDS) => checkReadiness({ progress, objectiveIds, changes });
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
    '1 of 3 mocks taken. Below 85% so far: D2: 80% (80 of 100); D3: 80% (80 of 100); D4: 80% (80 of 100); and 1 more.');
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

test('says when the mocks that are left are not enough', () => {
  const detail = (...mocks) => check({ ...emptyProgress(), mocks }).gates[0].detail;
  assert.equal(detail(), '0 of 3 mocks taken.');
  assert.equal(detail(mock(1, 10, 60)), '1 of 3 mocks taken.');
  const three = [mock(1, 10), mock(2, 11), mock(3, 12, 60)];
  assert.doesNotMatch(detail(...three), /new-mock/, 'mocks 4, 5 and 6 are enough');
  assert.match(detail(...three, mock(4, 13, 60)), /You need 3 more in a row, and only 2 new mocks are left\. Type new-mock/);
  assert.match(detail(...three, mock(4, 13), mock(5, 14, 60)), /need 3 more in a row, and only 1 new mock is left/);
  assert.match(detail(...three, mock(4, 13), mock(5, 14), mock(6, 15, 60)), /no new mock is left/);
  assert.doesNotMatch(detail(...three, mock(4, 13), mock(5, 14)), /new-mock/);
});

test('on track: the last two new mocks at 80%, and every domain at 70% in both together', () => {
  const taken = (n, day, percent, right = 7, total = 8) => ({ ...mock(n, day, percent), byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { correct: right, total, percent: 0 }])) });
  const level = (...mocks) => { const result = check({ ...emptyProgress(), mocks }); return [result.level, ...result.track.checks.map((c) => c.passed)]; };
  assert.deepEqual(level(), ['learning', false, false]);
  assert.deepEqual(level(taken(1, 10, 95)), ['learning', false, false]);
  assert.deepEqual(level(taken(1, 10, 80), taken(2, 12, 81)), ['on-track', true, true]);
  assert.deepEqual(level(taken(1, 10, 79.9), taken(2, 12, 90)), ['learning', false, true]);
  assert.deepEqual(level(taken(1, 10, 60), taken(2, 12, 81), taken(3, 14, 81)), ['on-track', true, true], 'an old low score does not matter');
  assert.deepEqual(level(taken(1, 10, 85, 5), taken(2, 12, 85, 7)), ['on-track', true, true], '5 and 7 of 8 are 75% together');
  assert.deepEqual(level(taken(1, 10, 85, 5), taken(2, 12, 85, 6)), ['learning', true, false]);
  assert.equal(check(readyProgress()).level, 'ready');
});
