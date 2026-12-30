import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePretest, DISCLAIMER, OFFICIAL_TESTS, officialResult, setOfficialResult } from '../../site/js/core/official.js';
import { checkReadiness, firstAttempts, mocksNeeded, mockTitle } from '../../site/js/core/readiness.js';
import { mergeProgress } from '../../site/js/core/merge.js';
import { createStore, emptyProgress, normalize, ProgressError, VERSION } from '../../site/js/core/store.js';
import { realFiles } from '../helpers.mjs';

const attempt = (mockId, day, percent) => ({
  mockId, submittedAt: `2026-12-${day}T10:00:00.000Z`, total: 65, percent, correct: 60,
  byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { correct: percent, total: 100, percent }])),
});
const withResult = (id, result, change = () => {}) => {
  const progress = emptyProgress();
  change(progress);
  setOfficialResult(progress, id, result);
  return progress;
};

test('only a passed practice exam moves the readiness check, also when it is corrected', () => {
  assert.equal(withResult('questionSet', { day: '2026-12-20', correct: 20 }).outsideExamPassedAt, null);
  assert.equal(withResult('pretest', { day: '2026-12-20', percent: 100 }).outsideExamPassedAt, null);
  assert.equal(withResult('practiceExam', { day: '2026-12-20', passed: false }).outsideExamPassedAt, null);
  const progress = withResult('practiceExam', { day: '2026-12-20', passed: true, score: 810 });
  assert.match(progress.outsideExamPassedAt, /^2026-12-(19|20|21)T/);
  setOfficialResult(progress, 'practiceExam', { day: '2026-12-20', passed: false });
  assert.equal(progress.outsideExamPassedAt, null);
});

test('a tick by hand for another outside exam is not lost', () => {
  const ticked = (progress) => { progress.outsideExamPassedAt = '2026-12-01T10:00:00.000Z'; };
  const progress = withResult('practiceExam', { day: '2026-12-20', passed: false }, ticked);
  assert.ok(progress.outsideExamPassedAt);
  setOfficialResult(progress, 'practiceExam', null);
  assert.ok(progress.outsideExamPassedAt);
  assert.deepEqual(progress.officialTests, {});
});

test('the pretest warns from 10 points below the last three first attempts', () => {
  const compare = (percent, mocks) => comparePretest(withResult('pretest', { day: '2026-12-20', percent }, (p) => { p.mocks = mocks; }));
  const mocks = [attempt('mock-1', 10, 50), attempt('mock-2', 11, 90), attempt('mock-3', 12, 91), attempt('mock-4', 13, 92)];
  assert.deepEqual(compare(81, mocks), { mocks: 3, average: 91, gap: 10, warning: true });
  assert.equal(compare(82, mocks).warning, false);
  assert.equal(compare(50, []), null, 'nothing to compare with');
  assert.equal(compare(50, [attempt('pretest-1', 10, 90), { ...attempt('mini', 11, 90), total: 20 }]), null, 'free tests and mini-mocks do not count');
  assert.equal(comparePretest(emptyProgress()), null);
});

test('a free test never counts towards readiness', () => {
  const progress = emptyProgress();
  progress.mocks = [attempt('pretest-1', 10, 100), attempt('pretest-2', 11, 100), attempt('mock-1', 12, 95)];
  assert.deepEqual(firstAttempts(progress.mocks).map((mock) => mock.mockId), ['mock-1']);
  assert.equal(mocksNeeded(firstAttempts(progress.mocks), [1, 2, 3, 4, 5]), 2);
  const gate = (id) => checkReadiness({ progress, objectiveIds: ['1.1.1'], changes: [] }).gates.find((entry) => entry.id === id);
  assert.equal(gate('mocks').passed, false);
  assert.equal(gate('outside').passed, false);
  progress.noSubscription = true;
  assert.match(gate('outside').detail, /free tests of this site do not count/);
});

test('texts: results, titles and the disclaimer', () => {
  assert.equal(officialResult('questionSet', { correct: 15 }).score, '15 of 20');
  assert.equal(officialResult('pretest', { percent: 78.5 }).score, '78.5%');
  assert.equal(officialResult('practiceExam', { passed: false, score: 690 }).score, 'Not passed');
  assert.deepEqual(OFFICIAL_TESTS.filter(({ free }) => free).map(({ free }) => mockTitle(free)), ['Free pretest', 'Free practice exam']);
  // The site owner approved exactly this text.
  assert.equal(DISCLAIMER, 'This is not an official AWS test. It was built by the site owner with the help of AI, and it reflects our own opinion of what the exam covers. The real test can be different, and a good score here does not guarantee a pass.');
  // Each test has its own page on AWS Skill Builder.
  assert.ok(OFFICIAL_TESTS.every(({ url }) => /^https:\/\/skillbuilder\.aws\/learn\/.+aifc01/.test(url)));
  assert.equal(new Set(OFFICIAL_TESTS.map(({ url }) => url)).size, 3);
});

test('saved results: old progress is upgraded, a backup keeps them, a damaged one is refused', () => {
  const old = { ...emptyProgress(), version: 5 };
  delete old.officialTests;
  delete old.noSubscription;
  const upgraded = normalize(old);
  assert.deepEqual([upgraded.version, upgraded.officialTests, upgraded.noSubscription], [VERSION, {}, false]);

  const officialTests = { questionSet: { day: '2026-12-20', correct: 15 }, practiceExam: { day: '2026-12-21', passed: true, score: 700 } };
  const store = createStore(null);
  store.update((progress) => { Object.assign(progress, { officialTests, noSubscription: true }); });
  const backup = store.readBackup(store.exportText());
  assert.deepEqual([backup.officialTests, backup.noSubscription], [officialTests, true]);

  for (const bad of [{ questionSet: { day: '2026-12-20', correct: 21 } }, { pretest: { day: 'x', percent: 50 } }, { pretest: { day: '2026-12-20', percent: 101 } }, { practiceExam: { day: '2026-12-20', passed: 'yes' } }, { pretest: null }, []]) {
    assert.throws(() => normalize({ ...emptyProgress(), officialTests: bad }), ProgressError, JSON.stringify(bad));
  }
});

test('both free tests together cover all 69 objectives', () => {
  const files = realFiles();
  const used = new Set([1, 2].flatMap((n) => files[`pretests/pretest-${n}.json`].items.map((item) => item.objectiveIds[0])));
  assert.equal(used.size, 69);
});

test('combining two devices keeps the results of both, and the newest of one test', () => {
  const phone = withResult('questionSet', { day: '2026-12-20', correct: 12 }, (p) => setOfficialResult(p, 'practiceExam', { day: '2026-12-24', passed: true, score: 780 }));
  const laptop = withResult('questionSet', { day: '2026-12-21', correct: 14 }, (p) => { p.noSubscription = true; });
  const both = mergeProgress(phone, laptop);
  assert.deepEqual(both.officialTests, { questionSet: { day: '2026-12-21', correct: 14 }, practiceExam: { day: '2026-12-24', passed: true, score: 780 } });
  assert.equal(both.noSubscription, true);
  assert.deepEqual(mergeProgress(laptop, phone).officialTests, both.officialTests);
  assert.deepEqual(mergeProgress(both, laptop).officialTests, both.officialTests);
  assert.equal(both.outsideExamPassedAt, phone.outsideExamPassedAt);
});
