import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../site/js/core/dates.js';
import { indexSyllabus, MOCK_NUMBERS } from '../../site/js/core/data.js';
import { mocksStillNeeded } from '../../site/js/core/readiness.js';
import { DEFAULT_GOAL, goalOf } from '../../site/js/core/review.js';
import { emptyProgress } from '../../site/js/core/store.js';
import { ankiCsv, cardQueue } from '../../site/js/pages/flashcards.js';
import { deeperPrompt, explainPrompt, redrawCheck, teachBackPrompt } from '../../site/js/pages/learn.js';
import { chooseRetests } from '../../site/js/pages/mistakes.js';
import { buildPlan, hoursFor, targetDate, updateTarget } from '../../site/js/pages/plan.js';
import { buildQuiz, challengePrompt, newSession, objectivesIn, seededRandom } from '../../site/js/pages/quiz.js';
import { progressText, sessionSteps } from '../../site/js/pages/today.js';
import { question, realFiles } from '../helpers.mjs';

const files = realFiles();
const syllabus = files['syllabus.json'];
const { objectives } = indexSyllabus(syllabus);
const today = '2026-12-25';
const q = (n, objective = '1.1.1', extra = {}) => question(`Q-${objective}-0${n}`, objective, `Question ${objective} ${n}`, extra);
const done = { completedAt: '2026-12-01T10:00:00.000Z' };

// --- Plan ---
const planFor = (days, weeklyHours, change = () => {}) => {
  const progress = emptyProgress();
  Object.assign(progress.settings, { examDate: addDays(today, days), weeklyHours });
  progress.plan = { startDate: today, autoTarget: false };
  change(progress);
  return buildPlan({ objectives, progress, today });
};
const fullMock = (n, percent, domain = 92) => ({
  mockId: `mock-${n}`, submittedAt: `2026-12-1${n}T10:00:00.000Z`, total: 65, correct: 60, percent,
  byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { correct: domain, total: 100, percent: domain }])),
});
const itemsOf = (plan) => plan.weeks.flatMap((week) => week.items);

test('plan: the default goal is what the plan calculates for it', () => {
  const progress = emptyProgress();
  const goal = goalOf(progress, today);
  assert.deepEqual(goal, {
    startDate: today, weeklyHours: 3, examDate: addDays(today, DEFAULT_GOAL.days), autoTarget: true, entered: { hours: 3, date: null, keepHours: false },
  });
  assert.equal(targetDate({ objectives, progress, ...goal, today }), goal.examDate);
  const plan = buildPlan({ objectives, progress, today });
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
    updateTarget(progress, objectives, today);
    return { exam: progress.settings.examDate, plan: buildPlan({ objectives, progress, today }) };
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
  updateTarget(progress, objectives, today);
  assert.equal(progress.settings.examDate, '2027-04-01');
  const target = (weeklyHours) => targetDate({ objectives, progress, startDate: '2027-01-01', weeklyHours, today });
  assert.ok(target(5) < target(3));
});

test('plan: a chosen exam date gives the weekly hours, and those hours fit', () => {
  const progress = emptyProgress();
  const hours = (examDate, startDate = today) => hoursFor({ objectives, progress, startDate, examDate, today });
  assert.ok(hours('2027-03-01') > hours('2027-04-01') && hours('2027-04-01') > hours('2027-07-01'));
  assert.ok(hours('2027-04-01', '2027-02-01') > hours('2027-04-01'), 'a later start needs more hours');
  for (const examDate of ['2027-01-20', '2027-02-10', '2027-04-01', '2027-07-01', '2028-07-01']) {
    const fits = (weeklyHours) => {
      const p = emptyProgress();
      Object.assign(p.settings, { examDate, weeklyHours });
      p.plan = { startDate: today, autoTarget: false };
      return buildPlan({ objectives, progress: p, today }).realistic;
    };
    assert.equal(fits(hours(examDate)), true, examDate);
  }
  assert.equal(hours('2026-12-28'), 80, 'no number of hours is enough, so the plan warns');
  // The two calculations agree with each other.
  for (const weeklyHours of [3, 5, 8]) assert.equal(hours(targetDate({ objectives, progress, startDate: today, weeklyHours, today })), weeklyHours);
});

test('plan: after the start date it counts from today', () => {
  const progress = emptyProgress();
  progress.studyDays = ['2027-01-01'];
  const plan = buildPlan({ objectives, progress, today: '2027-02-10' });
  assert.equal(plan.started, true);
  assert.equal(plan.weeks[0].start, '2027-02-10');
  assert.equal(plan.realistic, false, 'nothing done in six weeks, so the old target is too early');
});

test('plan: an exam date saved before start dates existed still gives a plan', () => {
  const progress = emptyProgress();
  Object.assign(progress.settings, { examDate: '2026-12-30', weeklyHours: 20 });
  assert.equal(buildPlan({ objectives, progress, today }).past, undefined);
});

test('plan: a target that is not after today gives no plan', () => {
  assert.equal(planFor(0, 10).past, true);
  assert.equal(planFor(-3, 10).past, true);
});

test('plan: every item is planned once, in order, inside the time', () => {
  const plan = planFor(84, 10);
  assert.equal(plan.realistic, true);
  assert.equal(plan.weeks.length, 12);
  assert.deepEqual(plan.left, []);
  assert.deepEqual(itemsOf(plan).filter((item) => item.type === 'lesson').map((item) => item.id), objectives.map((o) => o.id));
  assert.equal(itemsOf(plan).filter((item) => item.type === 'mock').length, 4);
  assert.equal(itemsOf(plan).at(-1).type, 'final');
  assert.equal(plan.weeks.at(-1).end, addDays(today, 83), 'the last study day is the day before the exam');
});

test('plan: warns when there is not enough time, and its advice works', () => {
  const plan = planFor(28, 5);
  assert.equal(plan.realistic, false);
  assert.ok(plan.left.length > 0);
  assert.ok(plan.neededHours > plan.availableHours);
  assert.equal(planFor(28, plan.hoursPerWeekNeeded).left.length, 0);
  assert.equal(buildPlan({ objectives, today, progress: { ...emptyProgress(), plan: { startDate: today, autoTarget: false }, settings: { examDate: plan.earliestDate, weeklyHours: 5 } } }).realistic, true);
});

test('plan: the advised weekly hours work for every date, or no hours are advised', () => {
  for (let days = 1; days <= 120; days += 1) {
    const plan = planFor(days, 1);
    assert.equal(plan.realistic, false);
    if (plan.hoursPerWeekNeeded === null) assert.equal(planFor(days, 80).realistic, false, `${days} days`);
    else {
      assert.equal(planFor(days, plan.hoursPerWeekNeeded).realistic, true, `${days} days`);
      if (plan.hoursPerWeekNeeded > 1) assert.equal(planFor(days, plan.hoursPerWeekNeeded - 1).realistic, false, `${days} days`);
    }
  }
});

test('plan: a target in the year 9999 cannot freeze the page', () => {
  assert.ok(buildPlan({ objectives, today, progress: { ...emptyProgress(), settings: { examDate: '9999-12-31', weeklyHours: 3 } } }).weeks.length <= 261);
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
  assert.ok(!itemsOf(plan).some((item) => item.id === 'practiceExam'));
});

test('plan: the official tests come after the lessons, mock 1 and mock 2, or at once when it is later', () => {
  const order = (change) => itemsOf(planFor(84, 10, change)).filter((item) => item.type !== 'lesson').map((item) => (item.type === 'mock' ? item.title[10] : item.id ?? item.type));
  const taken = (...results) => (p) => { p.mocks = results.map((percent, i) => fullMock(i + 1, percent)); };
  assert.deepEqual(order(), ['questionSet', '1', 'pretest', '2', 'practiceExam', '3', '4', 'final']);
  assert.deepEqual(order(taken(92)), ['questionSet', 'pretest', '2', 'practiceExam', '3', '4', 'final']);
  assert.deepEqual(order(taken(92, 92)), ['questionSet', 'pretest', 'practiceExam', '3', '4', 'final']);
  // A free pretest is no mock. It only takes the place of the paid test.
  assert.deepEqual(order((p) => { p.mocks = [{ ...fullMock(1, 92), mockId: 'pretest-1' }]; }), ['questionSet', '1', '2', 'practiceExam', '3', '4', 'final']);
});

test('plan: each paid test has a free one next to it, and without a subscription only the free one is left', () => {
  const steps = (change) => itemsOf(planFor(84, 10, change)).filter((item) => item.type === 'official').map(({ href, free }) => [href.startsWith('https:') ? 'aws' : href, free?.href ?? null]);
  assert.deepEqual(steps(), [['aws', null], ['aws', '#/mock/pretest-1'], ['aws', '#/mock/pretest-2']]);
  assert.deepEqual(steps((p) => { p.officialTests.noSubscriptionAt = '2026-12-20T10:00:00.000Z'; }), [['aws', null], ['#/mock/pretest-1', null], ['#/mock/pretest-2', null]]);
});

test('plan: a poor mock adds a reserve mock, as long as there is one', () => {
  const needed = (...results) => mocksStillNeeded(results.map((percent, i) => fullMock(i + 1, percent)));
  assert.deepEqual([needed(), needed(92), needed(92, 92), needed(92, 92, 92)], [3, 2, 1, 0]);
  assert.deepEqual([needed(70), needed(92, 70), needed(92, 92, 70), needed(70, 92, 92, 92)], [3, 3, 3, 0]);
  const weak = [1, 2, 3].map((n) => fullMock(n, 92, 80));
  assert.equal(mocksStillNeeded(weak), 1, '90% in each mock, but a domain is too low');
  const planned = (...results) => itemsOf(planFor(84, 10, (p) => { p.mocks = results.map((percent, i) => fullMock(i + 1, percent)); }))
    .filter((item) => item.type === 'mock').map((item) => Number(item.title[10]));
  const free = (from, to) => MOCK_NUMBERS.filter((n) => n >= from && n <= to);
  assert.deepEqual(planned(), [1, 2, 3, 4]);
  assert.deepEqual(planned(92, 92, 92), [4]);
  assert.deepEqual(planned(92, 70), free(3, 5));
  assert.deepEqual(planned(92, 92, 70), free(4, 6));
  const missing = (...results) => planFor(84, 10, (p) => { p.mocks = results.map((percent, i) => fullMock(i + 1, percent)); }).mocksMissing;
  const all = MOCK_NUMBERS.map(() => 92);
  assert.deepEqual([missing(), missing(...all), missing(...all.with(-1, 70))], [0, 0, 3]);
});

test('plan: labs come one a week, after their lessons, and never in the last week', () => {
  const labs = realFiles()['labs.json'].items;
  const plan = (days, hours, change = () => {}) => {
    const progress = emptyProgress();
    Object.assign(progress.settings, { examDate: addDays(today, days), weeklyHours: hours });
    progress.plan = { startDate: today, autoTarget: false };
    change(progress);
    return buildPlan({ objectives, progress, labs, today });
  };
  const slow = plan(DEFAULT_GOAL.days, 3);
  assert.equal(slow.weeks[0].labs[0].id, 'LAB-01', 'the cost alert is first');
  assert.ok(slow.weeks.every((week) => week.labs.length <= 1));
  assert.deepEqual(slow.weeks.at(-1).labs, []);
  const taught = new Set();
  for (const week of slow.weeks) {
    for (const item of week.items) if (item.type === 'lesson') taught.add(item.id);
    for (const lab of week.labs) if (lab.id !== 'LAB-01') assert.ok(lab.objectiveIds.every((id) => taught.has(id)), lab.id);
  }
  for (const [days, hours] of [[DEFAULT_GOAL.days, 3], [97, 8], [56, 16], [5, 3]]) {
    const { weeks, labsLeft } = plan(days, hours);
    assert.deepEqual([...weeks.flatMap((week) => week.labs), ...labsLeft].map((lab) => lab.id).sort(), labs.map((lab) => lab.id), `${days} days: each lab once`);
  }
  assert.deepEqual(slow.labsLeft, []);
  assert.deepEqual(plan(97, 8).labsLeft, []);
  const cleanedUp = plan(DEFAULT_GOAL.days, 3, (p) => { p.sessions.labs = { 'LAB-01': labs[0].cleanUp }; });
  assert.ok(!cleanedUp.weeks.some((week) => week.labs.some((lab) => lab.id === 'LAB-01')));
  assert.equal(cleanedUp.neededHours, slow.neededHours, 'labs are not part of the hours');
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

test('Anki export: header, quoting, HTML and tags', () => {
  const card = { ...cards[0], front: 'What does "<b>" mean, **really**?', back: 'Use `x`, then\ny & z', status: 'needs-review' };
  assert.equal(ankiCsv([card]), [
    '#separator:Comma', '#html:true', '#columns:Front,Back,Tags', '#tags column:3',
    '"What does &quot;&lt;b&gt;&quot; mean, <b>really</b>?","Use <code>x</code>, then<br>y &amp; z","AIF-C01 D1 1.1.1 F-1.1.1-01 verify"', '',
  ].join('\n'));
});

// --- Today ---
const steps = (change = {}, progress = emptyProgress()) => sessionSteps({
  progress, today, recall: 0, questionsDue: 0, cardsDue: 0, cardsNew: 0, next: { id: '1.1.1', title: 'Core AI terms' }, hasDiagnostic: true, ...change,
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

// --- Prompts ---
test('prompts carry the topic, my text and the rules', () => {
  assert.match(explainPrompt(lesson), /objective 1\.1\.1/);
  assert.match(deeperPrompt(lesson), /\[BEYOND EXAM\]/);
  assert.match(teachBackPrompt(lesson, ['AI', 'ML'], '  my words '), /My explanation:\n"""\nmy words\n"""/);
  const text = challengePrompt(practice[0], ['b']);
  assert.match(text, /Q-1\.1\.1-01/);
  assert.ok(text.includes(practice[0].options[1].text));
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
  assert.match(progressText({ progress: emptyProgress(), syllabus, today }), /Plan start: 2026-12-25\. Exam target: 2027-09-10 \(259 days, calculated, not booked\)\. Study time: 3 hours a week/);
});
