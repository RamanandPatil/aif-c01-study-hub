// The study plan. It is calculated from today every time, never saved, so it always
// fits the start date, the target date, the weekly hours and the lessons that are left.
import { active, indexSyllabus, loadComparisons, loadLabs, loadSyllabus, MOCK_NUMBERS } from '../core/data.js';
import { addDays, dayString, daysBetween, isDay } from '../core/dates.js';
import { domainTestScore } from '../core/insight.js';
import { OFFICIAL_TESTS } from '../core/official.js';
import { firstAttempts, mocksNeeded, mockTitle } from '../core/readiness.js';
import { goalOf } from '../core/review.js';
import { store } from '../core/store.js';
import { h, icon, notice, pageHeader } from '../core/ui.js';
import { setResult } from './compare.js';
import { labState } from './labs.js';
import { choice, save } from './quiz.js';

/** Minutes of work. Estimates: they are shown to the learner on the page. */
export const MINUTES = { lesson: 40, comparison: 5, domainTest: 45, questionSet: 45, mock: 150, outsideExam: 150, finalReview: 180 };
export const MAIN_MOCKS = 4;     // every learner takes these. The others are a reserve: only when 3 good ones in a row are still missing
// Together 40% of the time for reviews. From a simulation of every study day, December 2026.
const REVIEW_SHARE = 0.3; // daily recall and card reviews
const MIXED_SHARE = 0.1;  // one mixed quiz each week
const QUIZ_MINUTES = 1.5; // one question with its explanation
const MAX_HOURS = 80;     // a week
const MAX_DAYS = 5 * 365; // a target like the year 9999 would freeze the page
const SPARE_DAYS = 7;     // in a calculated target date, so that one missed week is not a problem
const MASTERY_DAYS = 7;   // an objective is mastered 7 or more days after its lesson

/** Weak domains get more time and strong ones less. No diagnostic: the same for all. */
export const paceOf = (percent) => (percent === undefined ? 1 : percent < 50 ? 1.25 : percent >= 80 ? 0.8 : 1);

export const longDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Everything that the plan needs from the content files. */
export async function loadCourse() {
  const [syllabus, comparisons, labs] = await Promise.all([loadSyllabus(), loadComparisons(), loadLabs()]);
  return { objectives: indexSyllabus(syllabus).objectives, comparisons: active(comparisons.items), labs: active(labs.items) };
}

/** Items by the last of their lessons, because that is when the learner knows enough for them. */
function byLastLesson(items, objectives) {
  const position = new Map(objectives.map(({ id }, i) => [id, i]));
  const found = new Map();
  for (const item of items) {
    const last = Math.max(...item.objectiveIds.map((id) => position.get(id) ?? -1));
    found.set(last, [...(found.get(last) ?? []), item]);
  }
  return found;
}

/**
 * The official AWS tests that are left, or our free versions for a learner without the paid
 * subscription. Nothing is left after a passed outside exam. Until then "Ready to book" needs one,
 * and our free version does not count, so the plan asks for an exam from another source.
 */
function outsideSteps(progress) {
  const { officialTests, noSubscription, outsideExamPassedAt } = progress;
  const own = new Set(progress.mocks.map(({ mockId }) => mockId));
  const step = (id, minutes, note) => {
    const test = OFFICIAL_TESTS.find((entry) => entry.id === id);
    if (outsideExamPassedAt || officialTests[id] || (noSubscription && own.has(test.free))) return [];
    if (noSubscription && test.free) return [{ type: 'free-test', id: test.free, title: mockTitle(test.free), note: 'Built by this site, not by AWS', href: `#/mock/${test.free}`, minutes }];
    return [{ type: 'outside', id, title: `Official AWS ${test.title.toLowerCase()}`, note, href: '#/progress/official', minutes }];
  };
  return {
    afterLessons: step('questionSet', MINUTES.questionSet, 'By AWS. Free, 20 questions'),
    beforeLastMock: step('pretest', MINUTES.outsideExam, 'By AWS. Needs a paid subscription. This site has a free version'),
    afterMocks: [
      ...step('practiceExam', MINUTES.outsideExam, 'By AWS. Needs a paid subscription. This site has a free version'),
      ...(!outsideExamPassedAt && (noSubscription || officialTests.practiceExam)
        ? [{ type: 'outside', id: 'otherExam', title: 'A full practice exam from another source', note: 'Not from this site. "Ready to book" needs a pass', href: '#/progress/official', minutes: MINUTES.outsideExam }] : []),
    ],
  };
}

/**
 * The work that is left, in order: [{ type, id?, title, note?, minutes, href?, optional? }].
 * An optional item counts no time, and the plan is realistic without it.
 */
function workload({ objectives, comparisons, labs }, progress) {
  const items = [];
  const setsAfter = byLastLesson(comparisons.filter((set) => {
    const { answered, total } = setResult(set, progress);
    return answered < total;
  }), objectives);
  const labsAfter = byLastLesson(labs.filter((lab) => labState(lab, progress) !== 'clean'), objectives);
  objectives.forEach(({ id, title, domainId }, i) => {
    const domain = Number(domainId.slice(1));
    if (!progress.lessons[id]?.completedAt) {
      items.push({ type: 'lesson', id, title: `${id} ${title}`, href: `#/learn/${id}`, minutes: Math.round(MINUTES.lesson * paceOf(progress.diagnostic?.byDomain[domain]?.percent)) });
    }
    for (const set of setsAfter.get(i) ?? []) {
      items.push({ type: 'comparison', id: set.id, title: `Compare: ${set.title}`, note: `${MINUTES.comparison} minutes`, href: `#/compare/${set.id}`, minutes: MINUTES.comparison });
    }
    for (const lab of labsAfter.get(i) ?? []) {
      items.push({ type: 'lab', id: lab.id, title: `Optional lab: ${lab.title}`, note: `${lab.minutes} minutes`, href: `#/labs/${lab.id}`, minutes: 0, optional: true });
    }
    if (objectives[i + 1]?.domainId !== domainId && !domainTestScore(progress.attempts, domain)) {
      items.push({ type: 'domain-test', id: domainId, title: `Domain test ${domainId}`, note: '20 new questions, and a review of every mistake', href: `#/domain-tests/${domain}`, minutes: MINUTES.domainTest });
    }
  });
  const taken = new Set(progress.mocks.map((mock) => mock.mockId));
  const fresh = MOCK_NUMBERS.filter((n) => !taken.has(`mock-${n}`));
  const main = fresh.filter((n) => n <= MAIN_MOCKS).length;
  const missing = mocksNeeded(firstAttempts(progress.mocks), [...new Set(objectives.map(({ domainId }) => domainId.slice(1)))]);
  const mocks = fresh.slice(0, Math.max(main, missing));
  const steps = outsideSteps(progress);
  items.push(...steps.afterLessons);
  const last = main ? mocks[main - 1] : mocks[0]; // the reserve never moves the pretest
  if (last === undefined) items.push(...steps.beforeLastMock);
  for (const n of mocks) {
    if (n === last) items.push(...steps.beforeLastMock);
    items.push({ type: 'mock', id: `mock-${n}`, title: `Mock exam ${n}, and a review of every mistake`, href: '#/mock', minutes: MINUTES.mock });
  }
  items.push(...steps.afterMocks);
  items.push({ type: 'final', title: 'Final review: cheat sheets, weak areas, open mistakes', minutes: MINUTES.finalReview });
  return items;
}

const minutesOf = (items) => items.reduce((sum, item) => sum + item.minutes, 0);

/** The minutes for this work in one day, and the days that it takes. */
function timing(items, weeklyHours) {
  const needed = minutesOf(items);
  const perDay = (weeklyHours * 60 * (1 - REVIEW_SHARE - MIXED_SHARE)) / 7;
  const lastLesson = items.findLastIndex(({ type }) => type === 'lesson');
  const untilLastLesson = minutesOf(items.slice(0, lastLesson + 1));
  const daysNeeded = Math.max(Math.ceil(needed / perDay), lastLesson >= 0 ? Math.ceil(untilLastLesson / perDay) + MASTERY_DAYS : 0);
  return { needed, perDay, daysNeeded };
}

/** The number of questions in the mixed quiz of a week: 10, 20 and so on, as the hours allow. */
export const quizLength = (weeklyHours) => Math.min(40, Math.max(10, Math.floor((weeklyHours * 60 * MIXED_SHARE) / QUIZ_MINUTES / 10) * 10));

/** The first day to study: the start date, or today when the start is in the past. */
const firstDay = (startDate, today) => (startDate > today ? startDate : today);

/** The target date for a start date and weekly hours: the work that is left, plus one spare week. */
export function targetDate({ course, progress, startDate, weeklyHours, today = dayString() }) {
  return addDays(firstDay(startDate, today), timing(workload(course, progress), weeklyHours).daysNeeded + SPARE_DAYS);
}

/**
 * The other way round: the weekly hours for a date the learner chose, in steps of half an hour.
 * Keeps up to one spare week. 80 when even 80 hours a week are not enough: the plan then warns.
 */
export function hoursFor({ course, progress, startDate, examDate, today = dayString() }) {
  const items = workload(course, progress);
  const days = daysBetween(firstDay(startDate, today), examDate);
  const spare = Math.min(SPARE_DAYS, Math.floor(days / 10));
  let weeklyHours = 0.5;
  while (weeklyHours < MAX_HOURS && timing(items, weeklyHours).daysNeeded > days - spare) weeklyHours += 0.5;
  return weeklyHours;
}

/** Saves a new target after the amount of work changed, unless the learner chose the date. */
export function updateTarget(progress, course, today = dayString()) {
  const goal = goalOf(progress, today);
  const { startDate, weeklyHours } = goal;
  if (goal.autoTarget) saveGoal(progress, { ...goal, examDate: targetDate({ course, progress, startDate, weeklyHours, today }) });
}

function saveGoal(progress, { startDate, weeklyHours, examDate, autoTarget, entered }) {
  Object.assign(progress.settings, { examDate, weeklyHours });
  progress.plan = { startDate, autoTarget, entered: { ...entered } };
}

/**
 * @param {{course: {objectives, comparisons, labs}, progress: object, today?: string}} input `course` is from loadCourse()
 * @returns { weeks: [{ start, end, minutes, items }], left: items that do not fit, without the optional ones,
 *     started, realistic, neededHours, availableHours, earliestDate, lessonsLeft, lessonsShort: lessons that do not fit,
 *     hoursPerWeekNeeded: enough for this date, or null when the plan is realistic or no number of hours is enough }
 *   or { past: true } when the target date is not after today
 */
export function buildPlan({ course, progress, today = dayString() }) {
  const { startDate, weeklyHours, examDate } = goalOf(progress, today);
  const from = firstDay(startDate, today);
  const days = Math.min(daysBetween(from, examDate), MAX_DAYS); // study days: up to the day before the exam
  if (days < 1) return { weeks: [], left: [], realistic: false, past: true };
  const items = workload(course, progress);
  const { needed, perDay, daysNeeded } = timing(items, weeklyHours);
  const available = perDay * days;

  // An item goes in the week in which it is finished.
  const weeks = [];
  for (let start = 0; start < days; start += 7) {
    const length = Math.min(7, days - start);
    weeks.push({ start: addDays(from, start), end: addDays(from, start + length - 1), last: start + length, items: [], minutes: 0 });
  }
  const left = [];
  let used = 0;
  for (const item of items) {
    used += item.minutes;
    const week = weeks.find(({ last }) => used <= perDay * last + 0.001);
    if (week) { week.items.push(item); week.minutes += item.minutes; } else if (!item.optional) left.push(item);
  }
  const realistic = daysNeeded <= days;
  // The same hours that the form fills in for a chosen date.
  const enough = realistic ? null : hoursFor({ course, progress, startDate, examDate, today });
  const lessons = (list) => list.filter(({ type }) => type === 'lesson').length;
  return {
    weeks, left, lessonsLeft: lessons(items), started: startDate <= today, realistic,
    lessonsShort: lessons(left),
    tooLateForMastery: needed <= available && daysNeeded > days,
    neededHours: Math.ceil(needed / (1 - REVIEW_SHARE - MIXED_SHARE) / 60),
    availableHours: Math.floor((weeklyHours * days) / 7),
    hoursPerWeekNeeded: enough && timing(items, enough).daysNeeded <= days ? enough : null,
    hoursPerDay: Math.round((weeklyHours / 7) * 10) / 10,
    earliestDate: addDays(from, daysNeeded),
  };
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Why a plan is not realistic, what is short, and what to change. */
export function shortageText(plan) {
  const advice = `${plan.hoursPerWeekNeeded ? `Study ${count(plan.hoursPerWeekNeeded, 'hour')} a week, or move` : `Even ${MAX_HOURS} hours a week are not enough. Move`} the exam to ${longDay(plan.earliestDate)} or later.`;
  if (plan.tooLateForMastery) return `The hours fit, but the lessons end less than ${MASTERY_DAYS} days before the exam. That is too late to prove that you remember them. ${advice}`;
  const other = plan.left.length - plan.lessonsShort; // comparisons, domain tests, mocks, the AWS tests or our free ones, the final review
  const missing = [
    plan.lessonsShort && `${plan.lessonsShort} of ${count(plan.lessonsLeft, 'lesson')}`,
    other && `${count(other, 'other step')} (such as mock exams and the final review)`,
  ].filter(Boolean).join(' and ');
  return `Not enough time. You are about ${count(plan.neededHours - plan.availableHours, 'hour')} short: the work takes about ${plan.neededHours} hours, and you have about ${plan.availableHours}. ${missing} ${plan.left.length === 1 ? 'does' : 'do'} not fit before the exam. ${advice}`;
}

/** A copy of the saved progress with this goal in it. Nothing is saved. */
function withGoal(goal) {
  const progress = structuredClone(store.get());
  saveGoal(progress, goal);
  return progress;
}

/**
 * The form for start date, weekly hours and target date. Settings uses it too.
 * Target calculated: start and hours give the date. Target chosen: start and date give the hours.
 * It opens with today as the start, or with a later start that was saved, and calculates from there.
 * When the time is too short it warns, and saving is still possible.
 * onChange gets the goal on screen, not saved yet, or null when it is not complete.
 */
export function goalForm(course, { onSaved = () => {}, onChange = () => {} } = {}) {
  const goal = goalOf(store.get());
  const entered = { ...goal.entered };
  const problem = h('p', { class: 'form-problem', role: 'alert' });
  const start = h('input', { type: 'date', id: 'start-date', name: 'startDate', value: firstDay(goal.startDate, dayString()) });
  const hours = h('input', { type: 'number', id: 'weekly-hours', name: 'weeklyHours', min: '0.5', max: MAX_HOURS, step: '0.5', inputmode: 'decimal', value: goal.weeklyHours, 'aria-describedby': 'target-help' });
  const target = h('input', { type: 'date', id: 'exam-date', name: 'examDate', value: goal.examDate, 'aria-describedby': 'target-help' });
  const auto = choice({ type: 'checkbox', name: 'autoTarget', value: 'yes', checked: goal.autoTarget }, 'Calculate the target date for me');
  const automatic = auto.querySelector('input');
  const help = h('p', { id: 'target-help', class: 'plan-hours' });
  const status = h('p', { class: 'goal-status', role: 'status' });
  const warning = h('div', { class: 'goal-warning', role: 'status' });
  const hoursOk = () => !hours.validity.badInput && Number(hours.value) >= 0.5 && Number(hours.value) <= MAX_HOURS;
  const tooFar = () => target.value > addDays(dayString(), MAX_DAYS);
  const targetOk = () => isDay(target.value) && target.value > dayString() && target.value > start.value && !tooFar();
  const calculated = {}; // what each mode showed last, to show the same again

  function showMode() {
    target.readOnly = automatic.checked;
    help.textContent = `${automatic.checked
      ? 'The target moves when you change the start date or the hours. Booked your exam? Turn this off and enter the real date.'
      : 'Enter your exam date, and the weekly hours are calculated. You can change them.'} The start is always today, unless you choose a later date.`;
  }
  /** Fills in the field that the site calculates, and shows the result before it is saved. */
  function recalculate() {
    problem.textContent = '';
    if (isDay(start.value)) {
      const input = { course, progress: store.get(), startDate: start.value };
      if (automatic.checked && hoursOk()) target.value = targetDate({ ...input, weeklyHours: Number(hours.value) });
      if (!automatic.checked && !entered.keepHours && targetOk()) hours.value = hoursFor({ ...input, examDate: target.value });
    }
    preview();
  }
  /** Turning the calculation on or off never loses a value that the learner typed. */
  function switchMode() {
    calculated[automatic.checked ? 'hours' : 'target'] = { start: start.value, hours: hours.value, target: target.value };
    if (automatic.checked) hours.value = entered.hours;
    else {
      if (entered.date) target.value = entered.date;
      if (entered.keepHours) hours.value = entered.hours;
    }
    showMode();
    const before = calculated[automatic.checked ? 'target' : 'hours'];
    const same = before?.start === start.value && (automatic.checked ? Number(before.hours) === Number(hours.value) : before.target === target.value);
    if (same) { target.value = before.target; hours.value = before.hours; }
    // Without a chosen date there is nothing to calculate yet.
    if (same || (!automatic.checked && !entered.date)) { problem.textContent = ''; preview(); } else recalculate();
  }
  function preview() {
    const goal = isDay(start.value) && hoursOk() && targetOk() ? values() : null;
    const plan = goal && buildPlan({ course, progress: withGoal(goal) });
    status.textContent = goal ? `${resultText(goal)}${savedText(goal)}` : '';
    warning.replaceChildren(...(plan && !plan.realistic ? [notice('warning', shortageText(plan))] : []));
    onChange(goal);
  }
  function resultText({ startDate, weeklyHours, examDate, autoTarget, entered: { keepHours } }) {
    if (autoTarget) return `Target: ${longDay(examDate)}.`;
    const time = `${count(weeklyHours, 'hour')} a week from ${startDate <= dayString() ? 'today' : longDay(startDate)} to ${longDay(examDate)}.`;
    return keepHours ? `Your choice: ${time}` : `You need ${time}`;
  }
  /** Says when the form is not what is saved. A start that only moved on to today is no change. */
  function savedText(goal) {
    const before = goalOf(store.get());
    const start = (day) => firstDay(day, dayString());
    if (goal.examDate === before.examDate && goal.weeklyHours === before.weeklyHours && goal.autoTarget === before.autoTarget
      && start(goal.startDate) === start(before.startDate)) return '';
    return ` Not saved yet.${store.get().plan && goal.examDate !== before.examDate ? ` Your saved target is ${longDay(before.examDate)}.` : ''}`;
  }
  const values = () => ({
    startDate: start.value, weeklyHours: Number(hours.value), examDate: target.value, autoTarget: automatic.checked,
    entered: automatic.checked ? entered : { ...entered, date: target.value },
  });
  const refuse = (field, text) => { problem.textContent = text; field.focus(); };

  const form = h('form', {
    class: 'goal', novalidate: true,
    onsubmit(event) {
      event.preventDefault();
      if (!isDay(start.value)) { refuse(start, 'Choose a start date.'); return; }
      if (!hoursOk()) { refuse(hours, `Weekly hours must be between 0.5 and ${MAX_HOURS}.`); return; }
      if (automatic.checked) recalculate();
      if (!isDay(target.value) || target.value <= dayString()) { refuse(target, 'Choose a target date after today.'); return; }
      if (target.value <= start.value) { refuse(target, 'The target date must be after the start date.'); return; }
      if (tooFar()) { refuse(automatic.checked ? start : target, 'The target date must be within 5 years from today.'); return; }
      problem.textContent = '';
      const saved = save((progress) => saveGoal(progress, values()));
      showMode();
      status.textContent = saved ? 'Saved.' : '';
      onSaved(saved);
    },
  },
  h('div', { class: 'field' }, h('label', { for: 'start-date' }, 'Start date'), start),
  h('div', { class: 'field' }, h('label', { for: 'weekly-hours' }, 'Study hours per week'), hours),
  h('div', { class: 'field' }, h('label', { for: 'exam-date' }, 'Target exam date'), target),
  h('div', { class: 'goal-auto' }, auto, help, status),
  warning,
  problem,
  h('button', { type: 'submit', class: 'button' }, 'Save'));
  start.addEventListener('input', recalculate);
  target.addEventListener('input', () => {
    if (isDay(target.value)) entered.date = target.value;
    entered.keepHours = false; // a new date asks for new hours
    recalculate();
  });
  hours.addEventListener('input', () => {
    if (hoursOk()) entered.hours = Number(hours.value);
    if (!automatic.checked) entered.keepHours = true;
    recalculate();
  });
  automatic.addEventListener('input', switchMode);
  showMode();
  // A chosen date that has passed stays as it is: the page asks for a new one.
  if (automatic.checked || targetOk()) recalculate();
  return form;
}

function itemRow({ href, title, note }) {
  const text = [h('span', {}, title), note && h('span', { class: 'plan-note' }, note)];
  return h('li', {}, href ? h('a', { href }, text) : h('span', { class: 'plan-other' }, text));
}

const hoursText = (minutes) => { const hours = Math.round(minutes / 6) / 10; return `${hours} ${hours === 1 ? 'hour' : 'hours'}`; };

function planView(plan, progress) {
  if (!plan) return notice('info', 'Enter a start date, your weekly hours and an exam date after both today and the start date, within 5 years. The plan appears here.');
  if (plan.past) return notice('warning', 'Your target date is today or in the past. Enter a new date above, or press Save to calculate it again.');
  const { weeklyHours } = goalOf(progress);
  // When it does not fit, the form above says so.
  const verdict = plan.realistic
    && h('p', { class: 'verdict' }, icon('check'), h('span', {}, `This plan fits. The work that is left takes about ${plan.neededHours} hours. With ${weeklyHours} hours a week you have about ${plan.availableHours}.${plan.hoursPerDay > 2 ? ` That is ${plan.hoursPerDay} hours every day, so check that you really have the time.` : ''}`));
  const questions = quizLength(weeklyHours);
  return h('div', {}, verdict,
    !progress.diagnostic && h('p', {}, h('a', { href: '#/diagnostic' }, 'Take the diagnostic'), ' to give your weaker domains more time in this plan.'),
    progress.diagnostic && h('p', {}, 'Lessons in domains below 50% in your diagnostic get more time. Domains at 80% or higher get less.'),
    h('ol', { class: 'weeks' }, plan.weeks.map((week, i) => {
      const quizRow = itemRow({ href: `#/quiz/lessons?count=${questions}`, title: 'Mixed quiz', note: `${questions} questions from all your finished lessons` });
      const restIsFree = plan.weeks.slice(i).every(({ items }) => !items.length) && !plan.left.length;
      return h('li', {},
        h('h2', {}, i === 0 && plan.started ? 'This week' : `Week ${i + 1}`, h('span', { class: 'sheet-weight' }, ` ${shortDay(week.start)} to ${shortDay(week.end)}`)),
        !week.items.length && h('p', {}, restIsFree ? 'Spare time. Clear your mistakes and retake weak topics.' : 'Continue the work of the week before. It finishes later.'),
        h('ul', {}, week.items.map(itemRow), quizRow),
        h('p', { class: 'plan-hours' }, week.items.length ? `${hoursText(week.minutes)} of new work, and about ${hoursText(weeklyHours * 60 * REVIEW_SHARE)} of daily reviews.` : ''));
    })),
    plan.left.length > 0 && h('section', {}, h('h2', {}, `Does not fit before the exam (${plan.left.length})`), h('ul', {}, plan.left.map(itemRow))),
    h('details', { class: 'sources' }, h('summary', {}, 'How this is calculated'),
      h('p', {}, `One lesson with its check, cards and practice questions: ${MINUTES.lesson} minutes. One comparison: ${MINUTES.comparison} minutes. One domain test with its review: ${MINUTES.domainTest} minutes. One mock with its review: ${hoursText(MINUTES.mock)}. The official question set: ${MINUTES.questionSet} minutes. The pretest and the practice exam: ${hoursText(MINUTES.outsideExam)} each, from AWS or in our free version. A full practice exam from another source, when you do not take or do not pass the one from AWS: ${hoursText(MINUTES.outsideExam)}. The final review: ${hoursText(MINUTES.finalReview)}. Daily reviews take ${REVIEW_SHARE * 100}% of your time, and the weekly mixed quiz ${MIXED_SHARE * 100}%. Labs are optional, so their time is not counted. Mock exams after number ${MAIN_MOCKS} are a reserve: they appear only when you still need good results in a row. A calculated target date also has one spare week. These are estimates, not AWS numbers.`)));
}

export async function render(root, { page }) {
  const course = await loadCourse();
  const result = h('div', { class: 'plan' });
  /** Draws the plan for the saved goal, or for the goal in the form while it changes. */
  const draw = (goal) => {
    const progress = goal ? withGoal(goal) : store.get();
    result.replaceChildren(planView(goal === null ? null : buildPlan({ course, progress }), progress));
  };
  draw(); // first, because the form draws again when it calculates a new goal
  root.append(pageHeader(page.title, page.about), goalForm(course, { onSaved: () => draw(), onChange: draw }), result);
}
