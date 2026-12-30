import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFICIAL_TESTS, isDone, openTests, pretestGap, setResult } from '../../site/js/core/official.js';
import { mergeProgress } from '../../site/js/core/merge.js';
import { checkReadiness, firstAttempts, mocksStillNeeded } from '../../site/js/core/readiness.js';
import { emptyProgress, normalize } from '../../site/js/core/store.js';
import { examSlug, mockTitle, newAttempt, PRETEST_NOTICE, reportHash, runningAttempt, submitAttempt } from '../../site/js/pages/mock.js';
import { realFiles } from '../helpers.mjs';

const at = (day) => new Date(`2027-01-${String(day).padStart(2, '0')}T10:00:00.000Z`);
const progress = (change = () => {}) => { const p = emptyProgress(); change(p); return p; };
const exam = (mockId, day, percent) => ({ mockId, startedAt: at(day).toISOString(), submittedAt: at(day).toISOString(), correct: 60, total: 65, percent, byDomain: {} });
const files = realFiles();
const PRETESTS = [1, 2].map((n) => files[`pretests/pretest-${n}.json`]);

test('a free pretest runs like a mock, but never counts towards readiness', () => {
  const [file] = PRETESTS;
  const p = progress((next) => { next.mockInProgress = newAttempt(file, at(1)); });
  assert.equal(runningAttempt(p).mockId, 'pretest-1');
  for (const { id, correct } of file.items) p.mockInProgress.answers[id] = correct;
  const result = submitAttempt(p, p.mockInProgress.startedAt, file.items, at(1));
  assert.deepEqual([result.percent, result.total, mockTitle(result.mockId), reportHash(result)], [100, 65, 'Free pretest 1', `#/mock/pretest-1/${at(1).getTime()}`]);
  assert.deepEqual(firstAttempts(p.mocks), []);
  assert.equal(mocksStillNeeded(p.mocks), 3);
  const { gates } = checkReadiness({ progress: p, objectiveIds: [], changes: [] });
  assert.deepEqual(gates.filter(({ id }) => ['mocks', 'domains', 'outside'].includes(id)).map(({ passed }) => passed), [false, false, false]);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(p))), p);
  assert.deepEqual([examSlug('mock-3'), examSlug('pretest-2')], ['3', 'pretest-2']);
});

test('both free pretests together cover all 69 objectives', () => {
  const used = new Set(PRETESTS.flatMap(({ items }) => items.map((item) => item.objectiveIds[0])));
  assert.equal(used.size, 69);
});

test('the notice has the wording that the site owner approved', () => {
  assert.equal(PRETEST_NOTICE, 'This is not an official AWS test. It was built by the site owner with the help of AI, and it reflects our own opinion of what the exam covers. The real test can be different, and a good score here does not guarantee a pass.');
});

test('a step is done with a result, or with the free test in its place', () => {
  const open = (change) => openTests(progress(change)).map(({ id }) => id);
  assert.deepEqual(open(), ['questionSet', 'pretest', 'practiceExam']);
  assert.deepEqual(open((p) => { setResult(p, 'questionSet', { correct: 15 }); p.mocks = [exam('pretest-1', 1, 70)]; }), ['practiceExam']);
  assert.deepEqual(open((p) => { p.outsideExamPassedAt = at(1).toISOString(); }), ['questionSet', 'pretest']);
  assert.equal(isDone(progress((p) => setResult(p, 'practiceExam', { passed: false, score: null })), OFFICIAL_TESTS[2]), true, 'also when it was not passed');
});

test('only a passed practice exam ticks the outside exam, and a correction takes back only its own tick', () => {
  const p = progress();
  setResult(p, 'questionSet', { correct: 20 }, at(1));
  setResult(p, 'pretest', { percent: 100 }, at(1));
  setResult(p, 'practiceExam', { passed: false, score: 650 }, at(2));
  assert.equal(p.outsideExamPassedAt, null);
  setResult(p, 'practiceExam', { passed: true, score: 800 }, at(3));
  assert.equal(p.outsideExamPassedAt, at(3).toISOString());
  setResult(p, 'practiceExam', null, at(4));
  assert.deepEqual([p.outsideExamPassedAt, 'practiceExam' in p.officialTests.results], [null, false]);
  p.outsideExamPassedAt = at(5).toISOString(); // by hand
  setResult(p, 'practiceExam', { passed: true, score: null }, at(6));
  setResult(p, 'practiceExam', { passed: false, score: null }, at(7));
  assert.equal(p.outsideExamPassedAt, at(5).toISOString());
});

test('warns when the official pretest is 10 or more points below the last 3 mocks', () => {
  const gap = (percent, ...mocks) => pretestGap(progress((p) => { p.mocks = mocks; if (percent !== null) setResult(p, 'pretest', { percent }); }));
  const mocks = [exam('mock-1', 1, 50), exam('mock-2', 2, 90), exam('mock-3', 3, 90), exam('mock-4', 4, 90)];
  assert.deepEqual(gap(80, ...mocks), { pretest: 80, mocks: 90 });
  assert.equal(gap(81, ...mocks), null);
  assert.equal(gap(null, ...mocks), null);
  assert.equal(gap(20), null, 'no mock yet');
  assert.equal(gap(20, exam('pretest-1', 1, 90)), null, 'a free pretest is not a mock');
});

test('combining two devices keeps the results of both, and the last correction', () => {
  const phone = progress((p) => { setResult(p, 'questionSet', { correct: 12 }, at(1)); setResult(p, 'practiceExam', { passed: true, score: 780 }, at(4)); });
  const laptop = progress((p) => { setResult(p, 'questionSet', { correct: 14 }, at(2)); p.officialTests.noSubscriptionAt = at(3).toISOString(); });
  const both = mergeProgress(phone, laptop);
  assert.deepEqual(both.officialTests, { noSubscriptionAt: at(3).toISOString(), results: { questionSet: { correct: 14, at: at(2).toISOString() }, practiceExam: { passed: true, score: 780, at: at(4).toISOString() } } });
  assert.deepEqual(mergeProgress(laptop, phone).officialTests, both.officialTests);
  assert.deepEqual(mergeProgress(both, laptop).officialTests, both.officialTests);
  assert.equal(both.outsideExamPassedAt, at(4).toISOString());
});
