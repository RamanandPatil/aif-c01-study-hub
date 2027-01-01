import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { addDays } from '../../site/js/core/dates.js';
import { indexSyllabus } from '../../site/js/core/data.js';
import { DEFAULT_GOAL, goalOf, recordCard } from '../../site/js/core/review.js';
import { emptyProgress } from '../../site/js/core/store.js';
import { ankiCsv, cardQueue } from '../../site/js/pages/flashcards.js';
import { deeperPrompt, explainPrompt, redrawCheck, teachBackPrompt } from '../../site/js/pages/learn.js';
import { chooseRetests } from '../../site/js/pages/mistakes.js';
import { buildPlan, hoursFor, quizLength, shortageText, targetDate, updateTarget } from '../../site/js/pages/plan.js';
import { QUIZ_COUNTS, buildQuiz, challengePrompt, newSession, objectivesIn, seededRandom } from '../../site/js/pages/quiz.js';
import { nextDomainTest } from '../../site/js/pages/domain-tests.js';
import { progressText, sessionSteps } from '../../site/js/pages/today.js';
import { question, realFiles } from '../helpers.mjs';

const files = realFiles();
const syllabus = files['syllabus.json'];
const { objectives } = indexSyllabus(syllabus);
const course = { objectives, comparisons: files['comparisons.json'].items, labs: files['labs.json'].items };
const today = '2026-12-25';
const q = (n, objective = '1.1.1', extra = {}) => question(`Q-${objective}-0${n}`, objective, `Question ${objective} ${n}`, extra);
const done = { completedAt: '2026-12-01T10:00:00.000Z' };

// --- Plan ---
const planFor = (days, weeklyHours, change = () => {}) => {
  const progress = emptyProgress();
  Object.assign(progress.settings, { examDate: addDays(today, days), weeklyHours });
  progress.plan = { startDate: today, autoTarget: false };
  change(progress);
  return buildPlan({ course, progress, today });
};
const itemsOf = (plan) => plan.weeks.flatMap((week) => week.items);

test('plan: the default goal is what the plan calculates for it', () => {
  const progress = emptyProgress();
  const goal = goalOf(progress, today);
  assert.deepEqual(goal, {
    startDate: today, weeklyHours: 3, examDate: addDays(today, DEFAULT_GOAL.days), autoTarget: true, entered: { hours: 3, date: null, keepHours: false },
  });
  assert.equal(targetDate({ course, progress, ...goal, today }), goal.examDate);
  const plan = buildPlan({ course, progress, today });
  assert.equal(plan.realistic, true);
  assert.equal(plan.started, true);
  assert.equal(plan.weeks[0].start, today);
});

test('plan: without a saved goal the start stops moving on the first day of study', () => {
  const progress = emptyProgress();
  assert.equal(goalOf(progress, '2027-01-10').startDate, '2027-01-10');
  progress.studyDays = ['2027-01-12', '2027-01-10'];
  const later = goalOf(progress, '2027-03-01');
  assert.deepEqual([later.startDate, later.examDate], ['2027-01-10', addDays('2027-01-10', DEFAULT_GOAL.days)]);
});

test('plan: a later start moves the target and every week by the same days', () => {
  const at = (startDate) => {
    const progress = emptyProgress();
    progress.plan = { startDate, autoTarget: true };
    updateTarget(progress, course, today);
    return { exam: progress.settings.examDate, plan: buildPlan({ course, progress, today }) };
  };
  const first = at('2027-01-01');
  const later = at('2027-01-15');
  assert.equal(later.exam, addDays(first.exam, 14));
  assert.deepEqual(later.plan.weeks.map((week) => week.start), first.plan.weeks.map((week) => addDays(week.start, 14)));
  assert.deepEqual(later.plan.weeks.map((week) => week.items), first.plan.weeks.map((week) => week.items));
});

test('plan: a date I chose never moves, and more hours bring a calculated date closer', () => {
  const progress = emptyProgress();
  progress.settings.examDate = '2027-04-01';
  progress.plan = { startDate: '2027-02-01', autoTarget: false };
  updateTarget(progress, course, today);
  assert.equal(progress.settings.examDate, '2027-04-01');
  const target = (weeklyHours) => targetDate({ course, progress, startDate: '2027-01-01', weeklyHours, today });
  assert.ok(target(5) < target(3));
});

test('plan: a chosen exam date gives the weekly hours, and those hours fit', () => {
  const progress = emptyProgress();
  const hours = (examDate, startDate = today) => hoursFor({ course, progress, startDate, examDate, today });
  assert.ok(hours('2027-03-01') > hours('2027-04-01') && hours('2027-04-01') > hours('2027-07-01'));
  assert.ok(hours('2027-04-01', '2027-02-01') > hours('2027-04-01'), 'a later start needs more hours');
  for (const examDate of ['2027-01-20', '2027-02-10', '2027-04-01', '2027-07-01', '2028-07-01']) {
    const fits = (weeklyHours) => {
      const p = emptyProgress();
      Object.assign(p.settings, { examDate, weeklyHours });
      p.plan = { startDate: today, autoTarget: false };
      return buildPlan({ course, progress: p, today }).realistic;
    };
    assert.equal(fits(hours(examDate)), true, examDate);
  }
  assert.equal(hours('2026-12-28'), 80, 'no number of hours is enough, so the plan warns');
  // The two calculations agree with each other.
  for (const weeklyHours of [3, 5, 8]) assert.equal(hours(targetDate({ course, progress, startDate: today, weeklyHours, today })), weeklyHours);
});

test('plan: after the start date it counts from today', () => {
  const progress = emptyProgress();
  progress.studyDays = ['2027-01-01'];
  const plan = buildPlan({ course, progress, today: '2027-02-10' });
  assert.equal(plan.started, true);
  assert.equal(plan.weeks[0].start, '2027-02-10');
  assert.equal(plan.realistic, false, 'nothing done in six weeks, so the old target is too early');
});

test('plan: an exam date saved before start dates existed still gives a plan', () => {
  const progress = emptyProgress();
  Object.assign(progress.settings, { examDate: '2026-12-30', weeklyHours: 20 });
  assert.equal(buildPlan({ course, progress, today }).past, undefined);
});

test('plan: a target that is not after today gives no plan', () => {
  assert.equal(planFor(0, 10).past, true);
  assert.equal(planFor(-3, 10).past, true);
});

test('plan: every item is planned once, in order, inside the time', () => {
  const plan = planFor(98, 10);
  assert.equal(plan.realistic, true);
  assert.equal(plan.weeks.length, 14);
  assert.deepEqual(plan.left, []);
  assert.deepEqual(itemsOf(plan).filter((item) => item.type === 'lesson').map((item) => item.id), objectives.map((o) => o.id));
  assert.equal(itemsOf(plan).filter((item) => item.type === 'mock').length, 4);
  assert.equal(itemsOf(plan).at(-1).type, 'final');
  assert.equal(plan.weeks.at(-1).end, addDays(today, 97), 'the last study day is the day before the exam');
});

test('plan: comparisons, labs and domain tests come right after the last lesson they need', () => {
  const plan = planFor(200, 10);
  const items = itemsOf(plan);
  const at = (id) => items.findIndex((item) => item.id === id);
  for (const item of [...course.comparisons, ...course.labs]) {
    const last = Math.max(...item.objectiveIds.map(at));
    assert.ok(at(item.id) > last, item.id);
    assert.ok(items.slice(last + 1, at(item.id)).every(({ type }) => type !== 'lesson'), `${item.id} is not late`);
  }
  assert.deepEqual(items.filter(({ type }) => type === 'domain-test').map(({ href }) => href), [1, 2, 3, 4, 5].map((n) => `#/domain-tests/${n}`));
  assert.equal(items[at('D1') + 1].id, '2.1.1');
  assert.ok(items.filter(({ type }) => type === 'lab').every(({ optional, minutes }) => optional && minutes === 0));
});

test('plan: comparisons, labs and domain tests that are finished are gone', () => {
  const [set] = course.comparisons;
  const [lab] = course.labs;
  const plan = planFor(200, 10, (p) => {
    p.attempts = [...set.questions.map(({ id }) => id), ...files['domain-tests/domain-1.json'].items.map(({ id }) => id)]
      .map((itemId, i) => ({ itemId, objectiveIds: ['1.1.1'], correct: i % 2 === 0, confidence: 'sure', source: itemId.startsWith('T') ? 'domain-test' : 'compare', at: '2026-12-20T10:00:00.000Z' }));
    p.sessions.labs = { [lab.id]: lab.cleanUp };
  });
  const ids = itemsOf(plan).map(({ id }) => id);
  assert.ok(!ids.includes(set.id) && !ids.includes(lab.id) && !ids.includes('D1'));
  assert.ok(ids.includes(course.comparisons[1].id) && ids.includes('D2'));
});

test('plan: an optional lab is never a reason to warn', () => {
  const plan = planFor(28, 5);
  assert.ok(plan.left.length > 0 && plan.left.every(({ type }) => type !== 'lab'));
});

test('plan: warns when there is not enough time, and its advice works', () => {
  const plan = planFor(28, 5);
  assert.equal(plan.realistic, false);
  assert.ok(plan.left.length > 0);
  assert.ok(plan.neededHours > plan.availableHours);
  assert.equal(planFor(28, plan.hoursPerWeekNeeded).left.length, 0);
  assert.equal(buildPlan({ course, today, progress: { ...emptyProgress(), plan: { startDate: today, autoTarget: false }, settings: { examDate: plan.earliestDate, weeklyHours: 5 } } }).realistic, true);
});

test('plan: the warning says how many hours and lessons are short', () => {
  const plan = planFor(28, 5);
  assert.equal(plan.lessonsShort, plan.left.filter((item) => item.type === 'lesson').length);
  const text = shortageText(plan);
  assert.ok(text.includes(`about ${plan.neededHours - plan.availableHours} hours short`), text);
  assert.ok(text.includes(`${plan.lessonsShort} of 69 lessons and ${plan.left.length - plan.lessonsShort} other steps (such as mock exams and the final review) do not fit`), text);
  assert.ok(text.includes(`Study ${plan.hoursPerWeekNeeded} hours a week`), text);
  assert.equal(plan.hoursPerWeekNeeded, hoursFor({ course, progress: emptyProgress(), startDate: today, examDate: addDays(today, 28), today }), 'the same as the form fills in');
  const allLessonsDone = planFor(5, 3, (p) => { for (const { id } of objectives) p.lessons[id] = done; });
  assert.match(shortageText(allLessonsDone), /fit before the exam/);
  assert.equal(allLessonsDone.lessonsShort, 0);
  assert.ok(!shortageText(allLessonsDone).includes('lesson'));
  assert.match(shortageText(planFor(3, 5)), /Even 80 hours a week are not enough\. Move the exam to/);
  assert.match(shortageText(planFor(12, 80)), /too late to prove/);
});

test('plan: mocks 5 and 6 appear only when three good mocks in a row are still missing', () => {
  const byDomain = (percent) => Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { correct: percent, total: 100, percent }]));
  const mocksAfter = (...scores) => itemsOf(planFor(200, 10, (p) => {
    p.mocks = scores.map((percent, i) => ({ mockId: `mock-${i + 1}`, submittedAt: `2026-12-1${i}T10:00:00.000Z`, total: 65, percent, byDomain: byDomain(percent) }));
  })).filter((item) => item.type === 'mock').map((item) => item.id);
  assert.deepEqual(mocksAfter(95, 95, 95), ['mock-4']);
  assert.deepEqual(mocksAfter(60, 95, 95, 95), []);
  assert.deepEqual(mocksAfter(95, 60, 95, 95), ['mock-5']);
  assert.deepEqual(mocksAfter(95, 95, 95, 60), ['mock-5', 'mock-6']);
  assert.deepEqual(mocksAfter(92, 70), ['mock-3', 'mock-4', 'mock-5'], 'as many as are needed');
});

test('plan: the official AWS tests come after the last lesson, before the last mock and after it', () => {
  const tail = (change) => itemsOf(planFor(300, 10, change)).filter(({ type }) => !['lesson', 'comparison', 'lab', 'domain-test'].includes(type)).map(({ id, type }) => id ?? type);
  const mocks = (...ids) => ids.map((mockId, i) => ({ mockId, submittedAt: `2026-12-1${i}T10:00:00.000Z`, total: 65, percent: 60 }));
  assert.deepEqual(tail(), ['questionSet', 'mock-1', 'mock-2', 'mock-3', 'pretest', 'mock-4', 'practiceExam', 'final']);
  assert.deepEqual(tail((p) => { p.officialTests = { questionSet: { day: today, correct: 15 }, pretest: { day: today, percent: 80 } }; }),
    ['mock-1', 'mock-2', 'mock-3', 'mock-4', 'practiceExam', 'final']);
  assert.deepEqual(tail((p) => { p.mocks = mocks('mock-1', 'mock-2', 'mock-3', 'mock-4'); }), ['questionSet', 'pretest', 'mock-5', 'mock-6', 'practiceExam', 'final'], 'also when only the reserve is left');
  assert.deepEqual(tail((p) => { p.mocks = mocks('mock-1', 'mock-2', 'mock-3', 'mock-4', 'mock-5', 'mock-6'); }), ['questionSet', 'pretest', 'practiceExam', 'final']);
  assert.deepEqual(tail((p) => { p.noSubscription = true; }), ['questionSet', 'mock-1', 'mock-2', 'mock-3', 'pretest-1', 'mock-4', 'pretest-2', 'otherExam', 'final'], 'the free versions take their place, and "Ready to book" still needs an exam from another source');
  assert.deepEqual(tail((p) => { p.noSubscription = true; p.outsideExamPassedAt = '2026-12-20T10:00:00.000Z'; }), ['mock-1', 'mock-2', 'mock-3', 'mock-4', 'final']);
  const failed = tail((p) => { p.officialTests = { practiceExam: { day: today, passed: false } }; });
  assert.deepEqual(failed.slice(-2), ['otherExam', 'final'], 'AWS repeats its questions, so after a fail it is another exam');
  assert.deepEqual(tail((p) => { p.noSubscription = true; p.mocks = mocks('pretest-1'); }), ['questionSet', 'mock-1', 'mock-2', 'mock-3', 'mock-4', 'pretest-2', 'otherExam', 'final']);
  assert.ok(tail((p) => { p.mocks = mocks('pretest-1'); }).includes('pretest'), 'the free version does not replace the paid test for a subscriber');
});

test('plan: the free tests need more time, because an exam from another source is added', () => {
  const target = (noSubscription) => targetDate({ course, progress: { ...emptyProgress(), noSubscription }, startDate: today, weeklyHours: 3, today });
  assert.ok(target(true) > target(false));
});

test('plan: a target in the year 9999 cannot freeze the page', () => {
  const plan = buildPlan({ course, today, progress: { ...emptyProgress(), settings: { examDate: '9999-12-31', weeklyHours: 3 } } });
  assert.ok(plan.weeks.length <= 261);
});

test('plan: hours alone are not enough, mastery needs a week', () => {
  const plan = planFor(5, 80);
  assert.equal(plan.realistic, false);
});

test('plan: finished work is not planned again', () => {
  const plan = planFor(84, 10, (p) => {
    p.lessons['1.1.1'] = done;
    p.mocks = [{ mockId: 'mock-2', submittedAt: '2026-12-20T10:00:00.000Z' }];
    p.outsideExamPassedAt = '2026-12-20T10:00:00.000Z';
  });
  assert.equal(plan.lessonsLeft, 68);
  assert.deepEqual(itemsOf(plan).filter((item) => item.type === 'mock').map((item) => item.title[10]), ['1', '3', '4']);
  assert.ok(!itemsOf(plan).some((item) => item.type === 'outside'));
});

test('plan: the diagnostic moves time to weak domains', () => {
  const plan = planFor(84, 10, (p) => { p.diagnostic = { byDomain: { 1: { percent: 100 }, 2: { percent: 20 }, 3: { percent: 60 } } }; });
  const minutes = (id) => itemsOf(plan).find((item) => item.id === id).minutes;
  assert.deepEqual([minutes('1.1.1'), minutes('2.1.1'), minutes('3.1.1'), minutes('4.1.1')], [32, 50, 40, 40]);
});

// --- Quiz ---
test('quiz: scopes', () => {
  const progress = emptyProgress();
  assert.equal(objectivesIn('all', objectives, progress).length, 69);
  assert.equal(objectivesIn('D1', objectives, progress).length, 17);
  assert.equal(objectivesIn('1.1', objectives, progress).length, 5);
  assert.deepEqual(objectivesIn('1.1.1', objectives, progress), ['1.1.1']);
  assert.deepEqual(objectivesIn('weak', objectives, progress), []);
  assert.equal(objectivesIn('9.9', objectives, progress), null);
  assert.equal(objectivesIn(undefined, objectives, progress), null);
});

test('quiz: every length the plan can ask for is a choice on the quiz page', () => {
  const lengths = new Set(Array.from({ length: 160 }, (_, i) => quizLength((i + 1) / 2)));
  assert.deepEqual([...lengths].sort((a, b) => a - b), [10, 20, 30, 40]);
  for (const length of lengths) assert.ok(QUIZ_COUNTS.includes(String(length)), `${length} questions`);
});

test('quiz: difficulty, count and older topics', () => {
  const pool = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => q(n, '1.1.1', { difficulty: n % 2 ? 'easy' : 'hard' }));
  const older = [1, 2, 3, 4, 5].map((n) => q(n, '2.1.1'));
  const progress = emptyProgress();
  const quiz = (options) => buildQuiz({ pool, progress, today, ...options });
  assert.equal(quiz({ count: 5 }).length, 5);
  assert.ok(quiz({ count: 10, difficulty: 'hard' }).every((item) => item.difficulty === 'hard'));
  assert.equal(quiz({ count: 10, difficulty: 'hard' }).length, 4);
  const mixed = quiz({ count: 10, older });
  assert.equal(mixed.filter((item) => item.objectiveIds[0] === '2.1.1').length, 3);
  assert.equal(new Set(mixed.map((item) => item.id)).size, 10);
});

test('quiz: the option order stays the same after a refresh', () => {
  const run = (seed) => { const random = seededRandom(seed); return [random(), random(), random()]; };
  assert.deepEqual(run('a:Q-1.1.1-01'), run('a:Q-1.1.1-01'));
  assert.notDeepEqual(run('a:Q-1.1.1-01'), run('b:Q-1.1.1-01'));
  assert.ok(run('x').every((n) => n >= 0 && n < 1));
  assert.deepEqual(newSession([q(1)], { kind: 'quiz' }).ids, ['Q-1.1.1-01']);
});

// --- Lesson check and retests ---
const lesson = files['lessons/1.1.json'].items[0];
const practice = files['questions/1.1.json'].items.filter((item) => item.objectiveIds[0] === '1.1.1');

test('lesson check: a new try uses practice questions, and falls back when they run out', () => {
  const progress = emptyProgress();
  const first = redrawCheck(lesson, practice, progress, lesson.check.map((item) => item.id));
  assert.equal(first.length, 3);
  assert.ok(first.every((item) => item.id.startsWith('Q-')));
  const second = redrawCheck(lesson, practice.slice(0, 5), progress, first.map((item) => item.id));
  assert.equal(new Set(second.map((item) => item.id)).size, 3);
  assert.deepEqual(redrawCheck(lesson, [], progress, []).map((item) => item.id), lesson.check.map((item) => item.id));
});

test('retest: a different question on the same objective, each used once', () => {
  const progress = emptyProgress();
  progress.mistakes = { 'Q-1.1.1-01': { objectiveId: '1.1.1' }, 'Q-1.1.1-02': { objectiveId: '1.1.1' } };
  progress.attempts = [{ itemId: 'Q-1.1.1-03' }];
  const pool = [1, 2, 3, 4].map((n) => q(n)).concat(q(1, '1.1.2'));
  const mistakes = [{ id: 'Q-1.1.1-01', objectiveId: '1.1.1' }, { id: 'Q-1.1.1-02', objectiveId: '1.1.1' }];
  const pairs = chooseRetests(mistakes, pool, new Map(), progress);
  assert.deepEqual(pairs.map((pair) => [pair.mistakeId, pair.question.id]), [['Q-1.1.1-01', 'Q-1.1.1-04'], ['Q-1.1.1-02', 'Q-1.1.1-03']]);
  const alone = chooseRetests([mistakes[0]], [], new Map([['Q-1.1.1-01', q(1)]]), progress);
  assert.equal(alone[0].question.id, 'Q-1.1.1-01');
  assert.deepEqual(chooseRetests([mistakes[0]], [], new Map([['Q-1.1.1-01', q(1, '1.1.1', { retired: true })]]), progress), []);
});

// --- Flashcards ---
const cards = files['flashcards/1.1.json'].items.filter((item) => item.objectiveIds[0] === '1.1.1');

test('cards: due ones first, then new ones up to the limit', () => {
  const progress = emptyProgress();
  progress.reviews = {
    [cards[2].id]: { step: 1, due: '2026-12-20', last: '2026-12-17' }, [cards[0].id]: { step: 4, due: '2027-01-20', last: '2026-12-21' },
    'F-1.1.1-99': { step: 0, due: '2026-12-01', last: '2026-11-30' },
  };
  const queue = cardQueue(cards.slice(0, 4), progress, { today, newLimit: 1 });
  assert.deepEqual(queue.due.map((card) => card.id), [cards[2].id], 'a card that no longer exists is skipped');
  assert.equal(queue.fresh.length, 1);
  assert.equal(queue.newLeft, 1);
});

test('cards: the limit for new cards counts the whole day, not one session', () => {
  const progress = emptyProgress();
  const many = Array.from({ length: 45 }, (_, i) => ({ id: `F-1.1.1-${String(i + 1).padStart(2, '0')}` }));
  const morning = new Date(2026, 11, 25, 9);
  const left = (day = today) => cardQueue(many, progress, { today: day }).fresh.length;
  progress.reviews[many[44].id] = { step: 0, due: today, last: '2026-12-24', lapses: 0 };
  recordCard(progress, many[44].id, 'good', morning);
  assert.equal(left(), 20, 'a review of an old card is not a new card');
  for (const card of many.slice(0, 15)) recordCard(progress, card.id, 'good', morning);
  recordCard(progress, many[0].id, 'again', morning);
  assert.equal(left(), 5, 'also when a session stopped halfway');
  for (const card of many.slice(15, 22)) recordCard(progress, card.id, 'easy', morning);
  assert.equal(left(), 0);
  assert.equal(cardQueue(many, progress, { today }).newLeft, 22);
  assert.equal(left('2026-12-26'), 20, 'the next day starts again');
});

test('Anki export: header, quoting, HTML and tags', () => {
  const card = { ...cards[0], front: 'What does "<b>" mean, **really**?', back: 'Use `x`, then\ny & z', status: 'needs-review' };
  assert.equal(ankiCsv([card]), [
    '#separator:Comma', '#html:true', '#columns:Front,Back,Tags', '#tags column:3',
    '"What does &quot;&lt;b&gt;&quot; mean, <b>really</b>?","Use <code>x</code>, then<br>y &amp; z","AIF-C01 D1 1.1.1 F-1.1.1-01 verify"', '',
  ].join('\n'));
});

// --- Today ---
const steps = (change = {}, progress = emptyProgress()) => sessionSteps({
  progress, today, recall: 0, questionsDue: 0, cardsDue: 0, cardsNew: 0, next: { id: '1.1.1', title: 'Value of the AWS Cloud' }, hasDiagnostic: true, ...change,
}).map((step) => `${step.id}${step.done ? ' done' : ''}`);

test('today: a new learner starts with the diagnostic, then the first lesson', () => {
  assert.deepEqual(steps(), ['diagnostic', 'lesson']);
  assert.deepEqual(steps({ hasDiagnostic: false }), ['lesson']);
  assert.deepEqual(steps({ hasDiagnostic: false, next: null }), []);
});

test('today: recall comes first, and each step can finish', () => {
  const progress = emptyProgress();
  progress.lessons['1.1.1'] = done;
  assert.deepEqual(steps({ recall: 5, questionsDue: 8, cardsDue: 4 }, progress), ['recall', 'questions', 'cards', 'lesson']);
  assert.deepEqual(steps({ recall: 5, questionsDue: 5, cardsDue: 4 }, progress), ['recall', 'cards', 'lesson']);
  progress.daily = { day: today, done: ['recall', 'cards'] };
  progress.lessons['1.1.2'] = { completedAt: new Date(2026, 11, 25, 9).toISOString() };
  assert.deepEqual(steps({ recall: 5 }, progress), ['recall done', 'cards done', 'lesson done']);
  progress.daily.day = '2026-12-24';
  assert.deepEqual(steps({ recall: 5 }, progress), ['recall', 'lesson done']);
});

test('today: a domain test comes when the last lesson of the domain is done, until it is taken', () => {
  const progress = emptyProgress();
  const ids = syllabus.domains[0].tasks.flatMap((task) => task.objectives.map(({ id }) => id));
  for (const id of ids.slice(1)) progress.lessons[id] = done;
  assert.equal(nextDomainTest(syllabus, progress), null);
  progress.lessons[ids[0]] = done;
  const domainTest = nextDomainTest(syllabus, progress);
  assert.equal(domainTest.id, 'D1');
  assert.deepEqual(steps({ domainTest, hasDiagnostic: false, next: { id: '2.1.1', title: 'x' } }), ['domain-test', 'lesson']);
  progress.attempts.push({ itemId: 'T1-Q01', objectiveId: '1.1.1', source: 'domain-test', correct: true, confidence: 'sure', at: '2026-12-20T10:00:00.000Z' });
  assert.equal(nextDomainTest(syllabus, progress), null);
});

// --- Prompts ---
test('prompts carry the topic, my text and the rules', () => {
  assert.match(explainPrompt(lesson), /objective 1\.1\.1/);
  assert.match(deeperPrompt(lesson), /\[BEYOND EXAM\]/);
  assert.match(teachBackPrompt(lesson, ['AI', 'ML'], '  my words '), /My explanation:\n"""\nmy words\n"""/);
  const text = challengePrompt(practice[0], ['b']);
  assert.match(text, /Q-1\.1\.1-01/);
  assert.ok(text.includes(practice[0].options[1].text));
});

test('the challenge prompt names this exam', () => {
  const text = challengePrompt(q(1), ['b']);
  assert.match(text, /studying for AWS AIF-C01 \(exam guide 1\.2\)/);
});

// The two study hubs share their code, so a text of the other one can be copied by mistake.
// `npm run validate` checks the content files. Comments may name the other hub.
test('no text in the site code names the other exam', async () => {
  const site = new URL('../../site/', import.meta.url);
  const paths = (await readdir(site, { recursive: true })).map((path) => path.replaceAll('\\', '/'))
    .filter((path) => !path.startsWith('data/') && /\.(?:js|html|css|webmanifest)$/.test(path));
  assert.ok(paths.includes('js/pages/quiz.js') && paths.includes('index.html'));
  for (const path of paths) {
    const code = (await readFile(new URL(path, site), 'utf8')).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /CLF-?C02|Cloud Practitioner/i, path);
  }
});

test('progress text: a mock has the local day, also just after midnight in India', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'Asia/Kolkata';
  try {
    const progress = emptyProgress();
    progress.mocks.push({ mockId: 'mock-1', startedAt: '2026-12-24T19:00:00.000Z', submittedAt: '2026-12-24T20:00:00.000Z', correct: 52, total: 65, percent: 80 });
    assert.match(progressText({ progress, syllabus, today }), /- mock-1, 2026-12-25: 80%/);
  } finally {
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
  }
});

test('progress text: scores, weak objectives, mistakes, reviews and mocks', () => {
  const progress = emptyProgress();
  Object.assign(progress.settings, { examDate: '2027-01-24', weeklyHours: 8 });
  progress.attempts = [
    { itemId: 'Q-1.1.1-01', objectiveId: '1.1.1', source: 'practice', correct: false, confidence: 'sure', at: '2026-12-20T10:00:00.000Z' },
    { itemId: 'Q-1.1.1-02', objectiveId: '1.1.1', source: 'practice', correct: true, confidence: 'guess', at: '2026-12-20T10:01:00.000Z' },
  ];
  progress.mistakes = { 'Q-1.1.1-01': { objectiveId: '1.1.1', kind: 'wrong', resolvedAt: null } };
  progress.mocks = [{ mockId: 'mock-1', submittedAt: '2026-12-21T10:00:00.000Z', total: 65, percent: 72.3, byDomain: { 1: { percent: 60 } } }];
  const text = progressText({ progress, syllabus, today, reviewsDue: 3 });
  for (const part of ['30 days', '8 hours a week', 'Reviews due now: 3', '50% of 2 answers correct, 1 of them guessed', '1.1.1 Core AI terms: 0% strong', 'Open mistakes (1)', 'mock-1, 2026-12-21: 72.3% (D1 60%)']) {
    assert.ok(text.includes(part), part);
  }
  assert.match(progressText({ progress: emptyProgress(), syllabus, today }), /Plan start: 2026-12-25\. Exam target: 2027-10-03 \(282 days, calculated, not booked\)\. Study time: 3 hours a week/);
});
