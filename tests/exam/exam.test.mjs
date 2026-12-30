import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReadiness } from '../../site/js/core/readiness.js';
import { answerState, clockText, paceOfAttempt, secondsLeft, suggestReason } from '../../site/js/core/scoring.js';
import { createStore, emptyProgress, normalize } from '../../site/js/core/store.js';
import { mistakePattern, MINI, newAttempt, nextActions, pickMini, questionsOf, runningAttempt, shortNames, submitAttempt, wrongAnswers } from '../../site/js/pages/mock.js';
import { masteryGaps, streaks, weeklyScores } from '../../site/js/pages/progress.js';
import { memoryStorage, question, realFiles } from '../helpers.mjs';
import { testMock } from './fixture.mjs';

const syllabus = realFiles()['syllabus.json'];
const objectives = syllabus.domains.flatMap((d) => d.tasks.flatMap((t) => t.objectives));
const start = new Date('2027-01-10T10:00:00.000Z');
const later = (minutes) => new Date(start.getTime() + minutes * 60_000);
const mock = testMock();

/** Progress with a running attempt: the first `right` questions correct, the next `wrong` ones wrong, the rest blank. */
function running(right = 65, wrong = 0, file = mock) {
  const progress = emptyProgress();
  progress.mockInProgress = newAttempt(file, start);
  file.items.forEach((q, i) => {
    if (i < right) progress.mockInProgress.answers[q.id] = [...q.correct];
    else if (i < right + wrong) progress.mockInProgress.answers[q.id] = ['b'];
  });
  return progress;
}
const submit = (progress, at = later(60), file = mock) => submitAttempt(progress, start.toISOString(), file.items, at);

test('the fixture has the shape of a real mock', () => {
  const split = [1, 2, 3, 4, 5].map((d) => mock.items.filter((q) => q.objectiveIds[0].startsWith(`${d}.`)).length);
  assert.deepEqual(split, [13, 16, 18, 9, 9]);
  assert.equal(new Set(mock.items.map((q) => q.id)).size, 65);
});

test('clock: counts from the start time, and stays inside 0 and the full time', () => {
  const attempt = newAttempt(mock, start);
  assert.equal(secondsLeft(attempt, start.getTime()), 5400);
  assert.equal(secondsLeft(attempt, later(89.99).getTime()), 1);
  assert.equal(secondsLeft(attempt, later(90).getTime()), 0);
  assert.equal(secondsLeft(attempt, later(6000).getTime()), 0, 'a phone that slept for days');
  assert.equal(secondsLeft(attempt, later(-30).getTime()), 5400, 'a clock that was moved back gives no extra time');
  assert.deepEqual([5400, 61, 0].map(clockText), ['90:00', '1:01', '0:00']);
});

test('submit: score, domains, attempts, mistakes, and nothing left running', () => {
  const progress = running(50, 10);
  const result = submit(progress);
  assert.deepEqual([result.correct, result.total, result.percent, result.timedOut], [50, 65, 76.9, false]);
  assert.equal(Object.values(result.byDomain).reduce((sum, d) => sum + d.total, 0), 65);
  assert.equal(result.submittedAt, later(60).toISOString());
  assert.equal(progress.mockInProgress, null);
  assert.equal(progress.attempts.length, 65);
  assert.ok(progress.attempts.every((a) => a.source === 'mock'));
  assert.equal(Object.keys(progress.mistakes).length, 15, 'wrong answers and blanks');
  assert.deepEqual(progress.reviews, {}, 'mock questions never come back as reviews');
  assert.doesNotThrow(() => normalize(JSON.parse(JSON.stringify(progress))), 'export and import keep it');
});

test('submit: a part of a multiple-response answer is wrong', () => {
  const progress = running(65);
  progress.mockInProgress.answers['M1-Q05'] = ['a'];
  assert.equal(submit(progress).correct, 64);
});

test('time out: the attempt ends at its deadline, also when I come back days later', () => {
  const progress = running(40);
  const result = submit(progress, later(5000));
  assert.equal(result.timedOut, true);
  assert.equal(result.submittedAt, later(90).toISOString());
  assert.ok(progress.attempts.every((a) => a.at === later(90).toISOString()));
  assert.equal(result.correct, 40);
});

test('submit: a second tab cannot save the same attempt again', () => {
  const storage = memoryStorage();
  const [one, two] = [createStore(storage), createStore(storage)];
  one.update((p) => { Object.assign(p, running(60)); });
  two.refresh();
  one.update((p) => { submit(p); });
  two.update((p) => { submit(p); });
  assert.equal(two.get().mocks.length, 1);
  assert.equal(two.get().attempts.length, 65);
});

test('a damaged running exam in a backup is ignored', () => {
  const progress = emptyProgress();
  assert.equal(runningAttempt(progress), null);
  for (const bad of [{}, 'x', { ...newAttempt(mock, start), startedAt: 'x' }, { ...newAttempt(mock, start), answers: { a: 1 } }, { ...newAttempt(mock, start), mockId: 'mock-9' }]) {
    progress.mockInProgress = bad;
    assert.equal(runningAttempt(progress), null);
  }
  progress.mockInProgress = newAttempt(mock, start);
  assert.equal(runningAttempt(progress).ids.length, 65);
});

test('a question that was retired during the exam still counts for that attempt', () => {
  const progress = running(65);
  const items = structuredClone(mock.items);
  items[3].retired = true;
  assert.equal(submitAttempt(progress, start.toISOString(), items, later(10)).total, 65);
  assert.equal(questionsOf(newAttempt({ ...mock, items }, start), items).length, 64, 'a new attempt leaves it out');
});

test('answer state', () => {
  const two = mock.items[4];
  assert.deepEqual([answerState(two), answerState(two, ['a']), answerState(two, ['a', 'b']), answerState(two, ['a', 'b', 'c'])], ['empty', 'part', 'full', 'part']);
});

test('mistake pattern: first guess, and the learner has the last word', () => {
  const options = (a, b) => question('x', '1.1.1', 'Which service fits?', {}).options.map((o) => ({ ...o, text: { a, b }[o.id] ?? o.text }));
  const names = shortNames(syllabus);
  assert.equal(suggestReason(mock.items[0], []), 'blank');
  assert.equal(suggestReason(mock.items[4], ['a']), 'misread');
  assert.equal(suggestReason(mock.items[0], ['b']), 'gap');
  assert.equal(suggestReason({ ...mock.items[0], stem: 'Which is NOT true?' }, ['b']), 'misread');
  assert.equal(suggestReason({ ...mock.items[0], style: 'comparison' }, ['b']), 'confused');
  assert.equal(suggestReason({ ...mock.items[0], options: options('Use Amazon Macie.', 'Use Amazon Inspector.') }, ['b'], names), 'confused');
  assert.equal(suggestReason({ ...mock.items[0], options: options('Use Amazon Macie daily.', 'Use Amazon Macie weekly.') }, ['b'], names), 'gap');

  const progress = running(60, 3);
  const attempt = submit(progress);
  const before = Object.fromEntries(mistakePattern(wrongAnswers(attempt, mock.items)));
  assert.equal(before.blank, 2);
  attempt.reasons[mock.items[60].id] = 'misread';
  const after = Object.fromEntries(mistakePattern(wrongAnswers(attempt, mock.items)));
  assert.equal(after.misread, (before.misread ?? 0) + 1);
});

test('next actions: always three, and they fit the result', () => {
  const actions = (right, wrong, nextMock = 2) => {
    const attempt = submit(running(right, wrong));
    return nextActions({ attempt, wrong: wrongAnswers(attempt, mock.items), objectives, nextMock });
  };
  for (const list of [actions(65, 0), actions(65, 0, null), actions(0, 65), actions(0, 0), actions(64, 1)]) {
    assert.equal(list.length, 3);
    assert.equal(new Set(list.map((a) => a.text)).size, 3);
  }
  assert.match(actions(30, 0)[0].text, /35 questions had no answer/);
  assert.match(actions(65, 0)[0].text, /Take Mock exam 2/);
  assert.match(actions(0, 65)[0].href, /^#\/learn\/\d\.\d\.\d$/);
});

test('readiness: three submitted mocks open the gates, and a broken entry never crashes', () => {
  const progress = emptyProgress();
  for (const n of [1, 2, 3]) {
    const file = testMock(n);
    progress.mockInProgress = { ...running(65, 0, file).mockInProgress };
    submit(progress, later(80), file);
  }
  const gates = () => Object.fromEntries(checkReadiness({ progress, objectiveIds: [1, 2, 3, 4, 5].map((d) => `${d}.1.1`), changes: [] }).gates.map((g) => [g.id, g]));
  assert.equal(gates().mocks.passed && gates().domains.passed && gates().mistakes.passed, true);
  assert.deepEqual(gates().coverage.missing, [1, 2, 3, 4, 5].map((d) => `${d}.1.1`), 'tested by the mock, but the lesson is not done');
  progress.mocks[2] = { mockId: 'mock-3', submittedAt: progress.mocks[2].submittedAt, total: 65, percent: 95 };
  assert.equal(gates().domains.passed, false);
  assert.equal(gates().domains.missing.length, 5);
});

test('readiness: a short mock does not count, and the default exam date decides about changes', () => {
  const progress = emptyProgress();
  const small = testMock(1, 10);
  progress.mockInProgress = newAttempt(small, start);
  submit(progress, later(5), small);
  const result = (effectiveDate) => checkReadiness({ progress, objectiveIds: ['1.1.1'], changes: [{ id: 'C', kind: 'exam', effectiveDate }] });
  assert.match(result(null).gates[0].detail, /0 of 3/);
  const gate = (date) => result(date).gates.find((g) => g.id === 'changes');
  assert.deepEqual([gate('2027-03-01').passed, gate('2028-01-01').passed], [false, true]);
  assert.deepEqual(gate('2027-03-01').missing, ['C']);
});

test('study streak', () => {
  const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-08', '2027-01-09'];
  assert.deepEqual(streaks(days, '2027-01-09'), { current: 2, best: 3, total: 5 });
  assert.equal(streaks(days, '2027-01-10').current, 2, 'today is not over yet');
  assert.equal(streaks(days, '2027-01-11').current, 0);
  assert.deepEqual(streaks([], '2027-01-11'), { current: 0, best: 0, total: 0 });
});

test('weekly scores start on Monday and leave mocks out', () => {
  const at = (day, correct, source = 'practice') => ({ at: `${day}T12:00:00.000Z`, correct, source });
  assert.deepEqual(weeklyScores([at('2027-01-04', true), at('2027-01-10', false), at('2027-01-11', true), at('2027-01-11', false, 'mock')]), [
    { week: '2027-01-04', correct: 1, total: 2, percent: 50 }, { week: '2027-01-11', correct: 1, total: 1, percent: 100 },
  ]);
});

test('mastery gaps say what to do next', () => {
  const progress = emptyProgress();
  assert.deepEqual(masteryGaps(progress, '1.1.1', '2027-01-05'), []);
  progress.lessons['1.1.1'] = { completedAt: '2027-01-04T12:00:00.000Z' };
  assert.deepEqual(masteryGaps(progress, '1.1.1', '2027-01-05'), ['answer 5 more questions', 'answer one correctly on 11 Jan or later']);
  assert.match(masteryGaps(progress, '1.1.1', '2027-01-20')[1], /now/);
});

test('pace: slow questions first, and null when nothing was measured', () => {
  assert.equal(paceOfAttempt({}, { a: true }), null);
  assert.equal(paceOfAttempt({ seconds: {} }, { a: true }), null);
  assert.deepEqual(paceOfAttempt({ seconds: { a: 30, b: 121, c: 300.4, gone: 900 } }, { a: true, b: true, c: false }),
    { median: 121, slow: [{ id: 'c', seconds: 300, right: false }, { id: 'b', seconds: 121, right: true }], slowRight: 1 });
});

test('the times of a mock are saved with the result, and an old attempt has none', () => {
  const progress = running(65);
  progress.mockInProgress.seconds['M1-Q01'] = 42;
  assert.equal(submit(progress).seconds['M1-Q01'], 42);
  const old = running(65);
  delete old.mockInProgress.seconds;
  assert.equal(submit(old).seconds, undefined);
  assert.deepEqual(normalize({ ...old, version: 4 }).mocks, old.mocks, 'a version 4 file keeps its mocks');
});

test('mini-mock: shares by domain, new questions first, never counts for readiness', () => {
  const pool = [1, 2, 3, 4, 5].flatMap((d) => Array.from({ length: 12 }, (_, i) => ({ ...question(`Q-${d}.1.1-${String(i + 1).padStart(2, '0')}`), objectiveIds: [`${d}.1.1`] })));
  const progress = emptyProgress();
  progress.attempts = pool.filter((q) => !/-0[1-7]$/.test(q.id)).map((q) => ({ itemId: q.id, objectiveId: q.objectiveIds[0], source: 'practice', correct: true, confidence: 'sure', at: '2027-01-01T10:00:00.000Z' }));
  const picked = pickMini(pool, { 1: 4, 2: 5, 3: 5, 4: 3, 5: 3 }, progress);
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => picked.filter((q) => q.objectiveIds[0].startsWith(`${d}.`)).length), [4, 5, 5, 3, 3]);
  assert.ok(picked.every((q) => /-0[1-7]$/.test(q.id)), 'seen questions are not needed');
  const file = { ...MINI, items: picked };
  progress.mockInProgress = newAttempt(file, start);
  assert.ok(runningAttempt(progress));
  const result = submitAttempt(progress, start.toISOString(), picked, later(20));
  assert.deepEqual([result.mockId, result.total], ['mini', 20]);
  assert.equal(progress.attempts.at(-1).source, 'practice');
  assert.match(checkReadiness({ progress, objectiveIds: ['1.1.1'], changes: [] }).gates[0].detail, /0 of 3/);
});
