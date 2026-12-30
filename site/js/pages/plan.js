// The study plan. It is calculated from today every time, never saved, so it always
// fits the start date, the target date, the weekly hours and the lessons that are left.
import { active, indexSyllabus, loadLabs, loadSyllabus, MOCK_NUMBERS } from '../core/data.js';
import { addDays, dayString, daysBetween, isDay } from '../core/dates.js';
import { isPaid, OFFICIAL_URL, onlyFree, openTests, pretestTitle } from '../core/official.js';
import { mocksStillNeeded } from '../core/readiness.js';
import { goalOf } from '../core/review.js';
import { store } from '../core/store.js';
import { h, icon, notice, pageHeader } from '../core/ui.js';
import { isFree, labState } from './labs.js';
import { choice, save } from './quiz.js';

/** Minutes of work. Estimates: they are shown to the learner on the page. */
export const MINUTES = { lesson: 40, mock: 150, finalReview: 180 };
/** Mocks in every plan. The others are a reserve: the plan adds one when a result makes it necessary. */
export const PLANNED_MOCKS = 4;
const REVIEW_SHARE = 0.4; // daily recall and card reviews. From a simulation of every study day, December 2026
const MAX_HOURS = 80;     // a week
const MAX_DAYS = 5 * 365; // a target like the year 9999 would freeze the page
const SPARE_DAYS = 7;     // in a calculated target date, so that one missed week is not a problem
const MASTERY_DAYS = 7;   // an objective is mastered 7 or more days after its lesson

/** Weak domains get more time and strong ones less. No diagnostic: the same for all. */
export const paceOf = (percent) => (percent === undefined ? 1 : percent < 50 ? 1.25 : percent >= 80 ? 0.8 : 1);

export const longDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const freeTest = (test) => ({ href: `#/mock/${test.free}`, title: `${pretestTitle(test.free)} of this site` });

/** The step of an official AWS test. `free`: the test of this site that can take its place. */
function officialItem(test, progress) {
  const step = { type: 'official', id: test.id, minutes: test.minutes };
  if (onlyFree(progress, test)) return { ...step, ...freeTest(test) };
  return { ...step, href: OFFICIAL_URL, title: `${test.title} on AWS Skill Builder`, paid: isPaid(test), free: isPaid(test) ? freeTest(test) : null };
}

/** The work that is left, in order, and the days it takes. */
function workload({ objectives, progress, weeklyHours }) {
  const items = objectives.filter(({ id }) => !progress.lessons[id]?.completedAt).map(({ id, title, domainId }) => ({
    type: 'lesson', id, title, minutes: Math.round(MINUTES.lesson * paceOf(progress.diagnostic?.byDomain[Number(domainId.slice(1))]?.percent)),
  }));
  const lessonsLeft = items.length;
  const lessonMinutes = items.reduce((sum, item) => sum + item.minutes, 0);
  const taken = new Set(progress.mocks.map((mock) => mock.mockId).filter((id) => id.startsWith('mock-'))); // not the free pretests
  const open = MOCK_NUMBERS.filter((n) => !taken.has(`mock-${n}`));
  const planned = open.slice(0, Math.max(open.filter((n) => n <= PLANNED_MOCKS).length, mocksStillNeeded(progress.mocks)));
  const mocksMissing = Math.max(mocksStillNeeded(progress.mocks) - planned.length, 0);
  const mocks = planned.map((n) => ({ type: 'mock', href: `#/mock/${n}`, title: `Mock exam ${n}, and a review of every mistake`, minutes: MINUTES.mock }));
  let placed = 0;
  for (const test of openTests(progress)) {
    const before = Math.max(test.afterMocks - taken.size, placed);
    items.push(...mocks.slice(placed, before), officialItem(test, progress));
    placed = before;
  }
  items.push(...mocks.slice(placed));
  items.push({ type: 'final', href: '#/final48', title: 'Final review: cheat sheets, weak areas, open mistakes', minutes: MINUTES.finalReview });

  const needed = items.reduce((sum, item) => sum + item.minutes, 0);
  const perDay = (weeklyHours * 60 * (1 - REVIEW_SHARE)) / 7;
  const daysNeeded = Math.max(Math.ceil(needed / perDay), lessonsLeft ? Math.ceil(lessonMinutes / perDay) + MASTERY_DAYS : 0);
  return { items, lessonsLeft, needed, perDay, daysNeeded, mocksMissing };
}

/** The fewest whole hours a week that make the plan realistic in this many days. null: even 80 are not enough. */
function wholeHoursFor(input, days) {
  for (let weeklyHours = 1; weeklyHours <= MAX_HOURS; weeklyHours += 1) if (workload({ ...input, weeklyHours }).daysNeeded <= days) return weeklyHours;
  return null;
}

/** The first day to study: the start date, or today when the start is in the past. */
const firstDay = (startDate, today) => (startDate > today ? startDate : today);

/** The target date for a start date and weekly hours: the work that is left, plus one spare week. */
export function targetDate({ objectives, progress, startDate, weeklyHours, today = dayString() }) {
  return addDays(firstDay(startDate, today), workload({ objectives, progress, weeklyHours }).daysNeeded + SPARE_DAYS);
}

/**
 * The other way round: the weekly hours for a date the learner chose, in steps of half an hour.
 * Keeps up to one spare week. 80 when even 80 hours a week are not enough: the plan then warns.
 */
export function hoursFor({ objectives, progress, startDate, examDate, today = dayString() }) {
  const days = daysBetween(firstDay(startDate, today), examDate);
  const spare = Math.min(SPARE_DAYS, Math.floor(days / 10));
  let weeklyHours = 0.5;
  while (weeklyHours < MAX_HOURS && workload({ objectives, progress, weeklyHours }).daysNeeded > days - spare) weeklyHours += 0.5;
  return weeklyHours;
}

/** Saves a new target after the amount of work changed, unless the learner chose the date. */
export function updateTarget(progress, objectives, today = dayString()) {
  const goal = goalOf(progress, today);
  const { startDate, weeklyHours } = goal;
  if (goal.autoTarget) saveGoal(progress, { ...goal, examDate: targetDate({ objectives, progress, startDate, weeklyHours, today }) });
}

function saveGoal(progress, { startDate, weeklyHours, examDate, autoTarget, entered }) {
  Object.assign(progress.settings, { examDate, weeklyHours });
  progress.plan = { startDate, autoTarget, entered: { ...entered } };
}

/**
 * Gives each week an optional lab, in the order of the Labs page, once all its lessons are done or
 * planned. Lab 1 sets the cost alert, so it never waits. A plan with fewer weeks than labs gets more in a week.
 * Labs are not part of the hours. `left`: labs that found no week.
 */
function placeLabs(weeks, labs, progress) {
  let left = labs.filter((lab) => labState(lab, progress) !== 'clean');
  const perWeek = Math.ceil(left.length / Math.max(weeks.length - 1, 1)); // the last week is for the final review
  const taught = new Set(Object.keys(progress.lessons).filter((id) => progress.lessons[id].completedAt));
  weeks.forEach((week, i) => {
    for (const { type, id } of week.items) if (type === 'lesson') taught.add(id);
    const last = i > 0 && i === weeks.length - 1;
    week.labs = last ? [] : left.filter((lab) => lab.id === 'LAB-01' || lab.objectiveIds.every((id) => taught.has(id))).slice(0, perWeek);
    left = left.filter((lab) => !week.labs.includes(lab));
  });
  return left;
}

/**
 * @param {{objectives: {id, title, domainId}[], progress: object, labs?: object[], today?: string}} input
 * @returns { weeks: [{ start, end, minutes, items: [{ type, id?, title, minutes }], labs }],
 *     left: items that do not fit, labsLeft: labs without a week,
 *     mocksMissing: new mocks that "Ready to book" still needs, but that do not exist,
 *     started, realistic, neededHours, availableHours, hoursPerWeekNeeded (null: impossible), earliestDate, lessonsLeft }
 *   or { past: true } when the target date is not after today
 */
export function buildPlan({ objectives, progress, labs = [], today = dayString() }) {
  const { startDate, weeklyHours, examDate } = goalOf(progress, today);
  const from = firstDay(startDate, today);
  const days = Math.min(daysBetween(from, examDate), MAX_DAYS); // study days: up to the day before the exam
  if (days < 1) return { weeks: [], left: [], realistic: false, past: true };
  const { items, lessonsLeft, needed, perDay, daysNeeded, mocksMissing } = workload({ objectives, progress, weeklyHours });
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
    if (week) { week.items.push(item); week.minutes += item.minutes; } else left.push(item);
  }
  return {
    weeks, left, mocksMissing, labsLeft: placeLabs(weeks, labs, progress), lessonsLeft, started: startDate <= today,
    realistic: daysNeeded <= days,
    tooLateForMastery: needed <= available && daysNeeded > days,
    neededHours: Math.ceil(needed / (1 - REVIEW_SHARE) / 60),
    availableHours: Math.floor((weeklyHours * days) / 7),
    hoursPerWeekNeeded: wholeHoursFor({ objectives, progress }, days), hoursPerDay: Math.round((weeklyHours / 7) * 10) / 10,
    earliestDate: addDays(from, daysNeeded),
  };
}

/**
 * The form for start date, weekly hours and target date. Settings uses it too.
 * Target calculated: start and hours give the date. Target chosen: start and date give the hours.
 * onChange gets the goal on screen, not saved yet, or null when it is not complete.
 */
export function goalForm(objectives, { onSaved = () => {}, onChange = () => {} } = {}) {
  const goal = goalOf(store.get());
  const entered = { ...goal.entered };
  const problem = h('p', { class: 'form-problem', role: 'alert' });
  const start = h('input', { type: 'date', id: 'start-date', name: 'startDate', value: goal.startDate });
  const hours = h('input', { type: 'number', id: 'weekly-hours', name: 'weeklyHours', min: '0.5', max: MAX_HOURS, step: '0.5', inputmode: 'decimal', value: goal.weeklyHours, 'aria-describedby': 'target-help' });
  const target = h('input', { type: 'date', id: 'exam-date', name: 'examDate', value: goal.examDate, 'aria-describedby': 'target-help' });
  const auto = choice({ type: 'checkbox', name: 'autoTarget', value: 'yes', checked: goal.autoTarget }, 'Calculate the target date for me');
  const automatic = auto.querySelector('input');
  const help = h('p', { id: 'target-help', class: 'plan-hours' });
  const status = h('p', { class: 'goal-status', role: 'status' });
  const hoursOk = () => !hours.validity.badInput && Number(hours.value) >= 0.5 && Number(hours.value) <= MAX_HOURS;
  const tooFar = () => target.value > addDays(dayString(), MAX_DAYS);
  const targetOk = () => isDay(target.value) && target.value > dayString() && target.value > start.value && !tooFar();
  const calculated = {}; // what each mode showed last, to show the same again

  function showMode() {
    target.readOnly = automatic.checked;
    const unsaved = store.get().plan ? '' : store.get().studyDays.length
      ? ' The start is the first day you studied.' : ' Until you save or start to study, the start date is always today.';
    help.textContent = `${automatic.checked
      ? 'The target moves when you change the start date or the hours. Booked your exam? Turn this off and enter the real date.'
      : 'Enter your exam date, and the weekly hours are calculated. You can change them.'}${unsaved}`;
  }
  /** Fills in the field that the site calculates, and shows the result before it is saved. */
  function recalculate() {
    problem.textContent = '';
    if (isDay(start.value)) {
      const input = { objectives, progress: store.get(), startDate: start.value };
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
    const complete = isDay(start.value) && hoursOk() && targetOk();
    status.textContent = complete
      ? `${automatic.checked ? `Target: ${longDay(target.value)}` : `${hours.value} ${Number(hours.value) === 1 ? 'hour' : 'hours'} a week from ${longDay(start.value)} to ${longDay(target.value)}`}. Not saved yet.` : '';
    onChange(complete ? values() : null);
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
  return form;
}

function itemRow(item) {
  if (item.type === 'lesson') return h('li', {}, h('a', { href: `#/learn/${item.id}` }, `${item.id} ${item.title}`));
  const link = h('a', { class: 'plan-other', href: item.href, rel: item.href.startsWith('#') ? null : 'noopener' }, item.title);
  if (item.type !== 'official' || item.href.startsWith('#')) return h('li', {}, link);
  return h('li', {}, link, item.paid ? ' (paid subscription)' : ' (free)',
    item.free && h('span', { class: 'plan-free' }, 'Or, without paying: ', h('a', { href: item.free.href }, item.free.title)),
    h('a', { class: 'plan-free', href: '#/progress/official' }, 'Enter your result'));
}

const labRow = (lab) => h('p', { class: 'plan-lab' }, 'Optional lab: ', h('a', { href: `#/labs/${lab.id}` }, lab.title), `, ${lab.minutes} minutes. ${isFree(lab) ? 'Free.' : 'Can cost money.'}`);

const hoursText = (minutes) => { const hours = Math.round(minutes / 6) / 10; return `${hours} ${hours === 1 ? 'hour' : 'hours'}`; };

function planView(plan, progress, labs) {
  if (!plan) return notice('info', 'Enter a start date, your weekly hours and an exam date after both today and the start date, within 5 years. The plan appears here.');
  if (plan.past) return notice('warning', 'Your target date is today or in the past. Enter a new date above, or press Save to calculate it again.');
  const { weeklyHours } = goalOf(progress);
  const verdict = plan.realistic
    ? h('p', { class: 'verdict' }, icon('check'), h('span', {}, `This plan fits. The work that is left takes about ${plan.neededHours} hours. With ${weeklyHours} hours a week you have about ${plan.availableHours}.${plan.hoursPerDay > 2 ? ` That is ${plan.hoursPerDay} hours every day, so check that you really have the time.` : ''}`))
    : notice('warning', plan.tooLateForMastery
      ? `The hours fit, but the lessons end less than ${MASTERY_DAYS} days before the exam. That is too late to prove that you remember them. Move the exam to ${longDay(plan.earliestDate)} or later${plan.hoursPerWeekNeeded ? `, or study about ${plan.hoursPerWeekNeeded} hours a week` : ''}.`
      : `This is not realistic. You need about ${plan.neededHours} hours and have about ${plan.availableHours}. ${plan.hoursPerWeekNeeded ? `Study about ${plan.hoursPerWeekNeeded} hours a week, or move` : 'Move'} the exam to ${longDay(plan.earliestDate)} or later.`);
  return h('div', {}, verdict,
    plan.mocksMissing > 0 && notice('warning', `"Ready to book" needs ${plan.mocksMissing} more new ${plan.mocksMissing === 1 ? 'mock' : 'mocks'} than this site has. A repeated mock does not count, so a new one must be written first.`),
    !progress.diagnostic && h('p', {}, h('a', { href: '#/diagnostic' }, 'Take the diagnostic'), ' to give your weaker domains more time in this plan.'),
    progress.diagnostic && h('p', {}, 'Lessons in domains below 50% in your diagnostic get more time. Domains at 80% or higher get less.'),
    h('ol', { class: 'weeks' }, plan.weeks.map((week, i) => h('li', {},
      h('h2', {}, i === 0 && plan.started ? 'This week' : `Week ${i + 1}`, h('span', { class: 'sheet-weight' }, ` ${shortDay(week.start)} to ${shortDay(week.end)}`)),
      week.items.length
        ? h('ul', {}, week.items.map(itemRow))
        : h('p', {}, plan.weeks.slice(i).every(({ items }) => !items.length) && !plan.left.length
          ? 'Spare time. Take mixed quizzes, clear your mistakes and retake weak topics.' : 'Continue the work of the week before. It finishes later.'),
      h('p', { class: 'plan-hours' }, week.items.length ? `${hoursText(week.minutes)} of new work, and about ${hoursText(weeklyHours * 60 * REVIEW_SHARE)} of daily reviews.` : ''),
      week.labs.map(labRow)))),
    plan.left.length > 0 && h('section', {}, h('h2', {}, `Does not fit before the exam (${plan.left.length})`), h('ul', {}, plan.left.map(itemRow))),
    plan.labsLeft.length > 0 && h('p', {}, `${plan.labsLeft.length === 1 ? 'One optional lab has' : `${plan.labsLeft.length} optional labs have`} no week in this plan. `, h('a', { href: '#/labs' }, 'Open Labs'), '.'),
    h('details', { class: 'sources' }, h('summary', {}, 'How this is calculated'),
      h('p', {}, `One lesson with its check, cards and practice questions: ${MINUTES.lesson} minutes. One mock with its review: ${hoursText(MINUTES.mock)}. The official question set: 45 minutes. The official pretest and the official practice exam, or our free test instead: 2.5 hours each. The final review: ${hoursText(MINUTES.finalReview)}. Daily reviews take ${REVIEW_SHARE * 100}% of your time. A calculated target date also has one spare week. These are estimates, not AWS numbers.`),
      h('p', {}, `Every plan has ${PLANNED_MOCKS} mocks. When a result is too low for "Ready to book", the plan adds another mock, as long as there is a new one. The official AWS tests come after the lessons, after mock 1 and after mock 2, so that you still have time to fix what they find, and one month of subscription can cover both paid ones. A step leaves the plan when you enter its result in Progress, or when you finish the free test in its place.`),
      labs.length > 0 && h('p', {}, `The labs are optional and not in these hours. All ${labs.length} together take about ${hoursText(labs.reduce((sum, lab) => sum + lab.minutes, 0))}. A lab leaves the plan when its clean-up list is ticked.`)));
}

export async function render(root, { page }) {
  const [syllabus, labFile] = await Promise.all([
    loadSyllabus(),
    loadLabs().catch((error) => { console.error(error); return { items: [] }; }), // optional, so the plan works without them
  ]);
  const { objectives } = indexSyllabus(syllabus);
  const labs = active(labFile.items);
  const result = h('div', { class: 'plan' });
  /** Draws the plan for the saved goal, or for the goal in the form while it changes. */
  const draw = (goal) => {
    const progress = goal ? structuredClone(store.get()) : store.get();
    if (goal) saveGoal(progress, goal); // only in this copy
    result.replaceChildren(planView(goal === null ? null : buildPlan({ objectives, progress, labs }), progress, labs));
  };
  root.append(pageHeader(page.title, page.about), goalForm(objectives, { onSaved: () => draw(), onChange: draw }), result);
  draw();
}
