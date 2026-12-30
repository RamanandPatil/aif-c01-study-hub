// The official AWS practice tests, and the free test of this site next to each paid one.
// Pure functions, no page code.
//
// progress.officialTests = { noSubscriptionAt: time or null, results: { [test id]: result } }
//   question set: { correct, at }   pretest: { percent, at }   practice exam: { passed, score, at }
// Only the result is saved, never a question of AWS. A result here is typed in by the learner.
import { firstAttempts } from './readiness.js';

/** The AWS page with all three tests (read on 30 December 2026). The exam page of AWS links to it. */
export const OFFICIAL_URL = 'https://skillbuilder.aws/category/exam-prep/ai-practitioner-AIF-C01';
export const QUESTION_SET_SIZE = 20;
/** A pretest this many points below the mocks of this site is a warning. */
export const GAP_WARNING = 10;
/** The scaled score of AWS goes from 100 to 1,000. It is never turned into a percentage. */
export const SCALED = { min: 100, max: 1000 };

/**
 * In the order of the plan. `afterMocks`: the step comes after this many mocks. `free`: the test of this
 * site that can take its place. The two paid tests are close together, so one month of subscription can cover both.
 */
export const OFFICIAL_TESTS = [
  { id: 'questionSet', title: 'Official Practice Question Set', minutes: 45, afterMocks: 0, free: null },
  { id: 'pretest', title: 'Official Pretest', minutes: 150, afterMocks: 1, free: 'pretest-1' },
  { id: 'practiceExam', title: 'Official Practice Exam', minutes: 150, afterMocks: 2, free: 'pretest-2' },
];

/** 'pretest-1' -> 'Free pretest 1' */
export const pretestTitle = (id) => id.replace(/^pretest-/, 'Free pretest ');
export const isPretest = (examId) => /^pretest-\d+$/.test(examId);
export const isPaid = (test) => test.free !== null;

const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const wholeIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const RESULT_RULES = {
  questionSet: ({ correct }) => wholeIn(correct, 0, QUESTION_SET_SIZE),
  pretest: ({ percent }) => Number.isFinite(percent) && percent >= 0 && percent <= 100,
  practiceExam: ({ passed, score }) => typeof passed === 'boolean' && (score === null || wholeIn(score, SCALED.min, SCALED.max)),
};
/** For normalize() in store.js. A result of an unknown test comes from a newer page, so it is fine. */
export const isResult = (id, result) => typeof result === 'object' && result !== null && isTime(result.at) && (RESULT_RULES[id]?.(result) ?? true);

/** The step is finished: a result is saved, or the free test in its place was taken. */
export function isDone(progress, test) {
  if (progress.officialTests.results[test.id]) return true;
  if (test.id === 'practiceExam' && progress.outsideExamPassedAt) return true;
  return test.free !== null && progress.mocks.some((exam) => exam.mockId === test.free);
}

/** The tests that are still open, in order. */
export const openTests = (progress) => OFFICIAL_TESTS.filter((test) => !isDone(progress, test));

/** The learner has no subscription, so only the free test is offered. */
export const onlyFree = (progress, test) => isPaid(test) && Boolean(progress.officialTests.noSubscriptionAt);

/**
 * Saves a result, or removes it with null. Call inside store.update().
 * A passed practice exam also ticks "Passed an outside practice exam". When that result changes, only a
 * tick that came from it goes away: one that the learner set by hand stays.
 */
export function setResult(progress, id, result, now = new Date()) {
  const { results } = progress.officialTests;
  const old = results[id];
  if (id === 'practiceExam' && old?.passed && progress.outsideExamPassedAt === old.at) progress.outsideExamPassedAt = null;
  if (result === null) { delete results[id]; return; }
  results[id] = { ...result, at: now.toISOString() };
  if (id === 'practiceExam' && result.passed) progress.outsideExamPassedAt ??= results[id].at;
}

/** { pretest, mocks } when the official pretest is much lower than the last 3 mocks of this site, else null. */
export function pretestGap(progress) {
  const pretest = progress.officialTests.results.pretest?.percent;
  const recent = firstAttempts(progress.mocks).slice(-3);
  if (pretest === undefined || !recent.length) return null;
  const mocks = Math.round(recent.reduce((sum, mock) => sum + mock.percent, 0) / recent.length);
  return mocks - pretest >= GAP_WARNING ? { pretest, mocks } : null;
}

/** '16 of 20 correct' */
export function resultText(id, result) {
  if (id === 'questionSet') return `${result.correct} of ${QUESTION_SET_SIZE} correct`;
  if (id === 'pretest') return `${result.percent}% correct`;
  return `${result.passed ? 'Passed' : 'Not passed'}${result.score === null ? '' : `, scaled score ${result.score}`}`;
}
