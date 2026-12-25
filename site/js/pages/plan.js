// The study plan. It is calculated from today every time, never saved, so it always
// fits the start date, the target date, the weekly hours and the lessons that are left.
import { indexSyllabus, loadSyllabus } from '../core/data.js';
import { addDays, dayString, daysBetween, isDay } from '../core/dates.js';
import { goalOf } from '../core/review.js';
import { store } from '../core/store.js';
import { h, icon, notice, pageHeader } from '../core/ui.js';
import { choice, save } from './quiz.js';

/** Minutes of work. Estimates: they are shown to the learner on the page. */
export const MINUTES = { lesson: 40, mock: 150, outsideExam: 150, finalReview: 180 };
export const MOCKS = 4;
const REVIEW_SHARE = 0.2; // daily recall and card reviews
const SPARE_DAYS = 7;     // in a calculated target date, so that one missed week is not a problem
const MASTERY_DAYS = 7;   // an objective is mastered 7 or more days after its lesson

/** Weak domains get more time and strong ones less. No diagnostic: the same for all. */
export const paceOf = (percent) => (percent === undefined ? 1 : percent < 50 ? 1.25 : percent >= 80 ? 0.8 : 1);

export const longDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The work that is left, in order, and the days it takes. */
function workload({ objectives, progress, weeklyHours }) {
  const items = objectives.filter(({ id }) => !progress.lessons[id]?.completedAt).map(({ id, title, domainId }) => ({
    type: 'lesson', id, title, minutes: Math.round(MINUTES.lesson * paceOf(progress.diagnostic?.byDomain[Number(domainId.slice(1))]?.percent)),
  }));
  const lessonsLeft = items.length;
  const lessonMinutes = items.reduce((sum, item) => sum + item.minutes, 0);
  const taken = new Set(progress.mocks.map((mock) => mock.mockId));
  for (let n = 1; n <= MOCKS; n += 1) {
    if (!taken.has(`mock-${n}`)) items.push({ type: 'mock', title: `Mock exam ${n}, and a review of every mistake`, minutes: MINUTES.mock });
  }
  if (!progress.outsideExamPassedAt) items.push({ type: 'outside', title: 'Official practice exam on AWS Skill Builder', minutes: MINUTES.outsideExam });
  items.push({ type: 'final', title: 'Final review: cheat sheets, weak areas, open mistakes', minutes: MINUTES.finalReview });

  const needed = items.reduce((sum, item) => sum + item.minutes, 0);
  const perDay = (weeklyHours * 60 * (1 - REVIEW_SHARE)) / 7;
  const daysNeeded = Math.max(Math.ceil(needed / perDay), lessonsLeft ? Math.ceil(lessonMinutes / perDay) + MASTERY_DAYS : 0);
  return { items, lessonsLeft, needed, perDay, daysNeeded };
}

/** The first day to study: the start date, or today when the start is in the past. */
const firstDay = (startDate, today) => (startDate > today ? startDate : today);

/** The target date for a start date and weekly hours: the work that is left, plus one spare week. */
export function targetDate({ objectives, progress, startDate, weeklyHours, today = dayString() }) {
  return addDays(firstDay(startDate, today), workload({ objectives, progress, weeklyHours }).daysNeeded + SPARE_DAYS);
}

/** Saves a new target after the amount of work changed, unless the learner chose the date. */
export function updateTarget(progress, objectives, today = dayString()) {
  const { startDate, weeklyHours, autoTarget } = goalOf(progress);
  if (autoTarget) saveGoal(progress, { startDate, weeklyHours, autoTarget, examDate: targetDate({ objectives, progress, startDate, weeklyHours, today }) });
}

function saveGoal(progress, { startDate, weeklyHours, examDate, autoTarget }) {
  Object.assign(progress.settings, { examDate, weeklyHours });
  progress.plan = { startDate, autoTarget };
}

/**
 * @param {{objectives: {id, title, domainId}[], progress: object, today?: string}} input
 * @returns { weeks: [{ start, end, minutes, items: [{ type, id?, title, minutes }] }], left: items that do not fit,
 *     started, realistic, neededHours, availableHours, hoursPerWeekNeeded, earliestDate, lessonsLeft }
 *   or { past: true } when the target date is not after today
 */
export function buildPlan({ objectives, progress, today = dayString() }) {
  const { startDate, weeklyHours, examDate } = goalOf(progress);
  const from = firstDay(startDate, today);
  const days = daysBetween(from, examDate); // study days: up to the day before the exam
  if (days < 1) return { weeks: [], left: [], realistic: false, past: true };
  const { items, lessonsLeft, needed, perDay, daysNeeded } = workload({ objectives, progress, weeklyHours });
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
    weeks, left, lessonsLeft, started: startDate <= today,
    realistic: daysNeeded <= days,
    tooLateForMastery: needed <= available && daysNeeded > days,
    neededHours: Math.ceil(needed / (1 - REVIEW_SHARE) / 60),
    availableHours: Math.floor((weeklyHours * days) / 7),
    hoursPerWeekNeeded: Math.ceil((needed / (1 - REVIEW_SHARE) / 60) / (days / 7)),
    earliestDate: addDays(from, daysNeeded),
  };
}

/** The form for start date, weekly hours and target date. Settings uses it too. */
export function goalForm(objectives, onSaved = () => {}) {
  const goal = goalOf(store.get());
  const problem = h('p', { class: 'form-problem', role: 'alert' });
  const start = h('input', { type: 'date', id: 'start-date', name: 'startDate', value: goal.startDate });
  const hours = h('input', { type: 'number', id: 'weekly-hours', name: 'weeklyHours', min: '0.5', max: '80', step: '0.5', inputmode: 'decimal', value: goal.weeklyHours });
  const target = h('input', { type: 'date', id: 'exam-date', name: 'examDate', value: goal.examDate, 'aria-describedby': 'target-help' });
  const auto = choice({ type: 'checkbox', name: 'autoTarget', value: 'yes', checked: goal.autoTarget }, 'Calculate the target date for me');
  const automatic = auto.querySelector('input');
  const help = h('p', { id: 'target-help', class: 'plan-hours' });
  const hoursOk = () => !hours.validity.badInput && Number(hours.value) >= 0.5 && Number(hours.value) <= 80;

  function showMode() {
    target.readOnly = automatic.checked;
    help.textContent = automatic.checked
      ? 'The target moves when you change the start date or the hours. Booked your exam? Turn this off and enter the real date.'
      : 'The target date stays as you enter it. The plan warns you when it is too early.';
  }
  /** Shows the new target while the learner still changes the other fields. */
  function preview() {
    showMode();
    if (automatic.checked && isDay(start.value) && hoursOk()) {
      target.value = targetDate({ objectives, progress: store.get(), startDate: start.value, weeklyHours: Number(hours.value) });
    }
  }
  const refuse = (field, text) => { problem.textContent = text; field.focus(); };

  const form = h('form', {
    class: 'goal', novalidate: true,
    onsubmit(event) {
      event.preventDefault();
      if (!isDay(start.value)) { refuse(start, 'Choose a start date.'); return; }
      if (!hoursOk()) { refuse(hours, 'Weekly hours must be between 0.5 and 80.'); return; }
      preview();
      if (!isDay(target.value) || target.value <= dayString()) { refuse(target, 'Choose a target date after today.'); return; }
      if (target.value <= start.value) { refuse(target, 'The target date must be after the start date.'); return; }
      problem.textContent = '';
      onSaved(save((progress) => saveGoal(progress, {
        startDate: start.value, weeklyHours: Number(hours.value), examDate: target.value, autoTarget: automatic.checked,
      })));
    },
  },
  h('div', { class: 'field' }, h('label', { for: 'start-date' }, 'Start date'), start),
  h('div', { class: 'field' }, h('label', { for: 'weekly-hours' }, 'Study hours per week'), hours),
  h('div', { class: 'field' }, h('label', { for: 'exam-date' }, 'Target exam date'), target),
  h('div', { class: 'goal-auto' }, auto, help),
  problem,
  h('button', { type: 'submit', class: 'button' }, 'Save'));
  for (const field of [start, hours, automatic]) field.addEventListener('input', preview);
  showMode();
  return form;
}

function itemRow(item) {
  if (item.type === 'lesson') return h('li', {}, h('a', { href: `#/learn/${item.id}` }, `${item.id} ${item.title}`));
  return h('li', {}, h('span', { class: 'plan-other' }, item.title));
}

const hoursText = (minutes) => { const hours = Math.round(minutes / 6) / 10; return `${hours} ${hours === 1 ? 'hour' : 'hours'}`; };

function planView(plan, progress) {
  if (plan.past) return notice('warning', 'Your target date is today or in the past. Enter a new date above, or press Save to calculate it again.');
  const { weeklyHours } = goalOf(progress);
  const verdict = plan.realistic
    ? h('p', { class: 'verdict' }, icon('check'), h('span', {}, `This plan fits. You need about ${plan.neededHours} hours and have about ${plan.availableHours}.`))
    : notice('warning', plan.tooLateForMastery
      ? `The hours fit, but the lessons end less than ${MASTERY_DAYS} days before the exam. That is too late to prove that you remember them. Move the exam to ${longDay(plan.earliestDate)} or later, or study more hours each week.`
      : `This is not realistic. You need about ${plan.neededHours} hours and have about ${plan.availableHours}. ${plan.hoursPerWeekNeeded <= 80 ? `Study about ${plan.hoursPerWeekNeeded} hours a week, or move` : 'Move'} the exam to ${longDay(plan.earliestDate)} or later.`);
  return h('div', {}, verdict,
    !progress.diagnostic && h('p', {}, h('a', { href: '#/diagnostic' }, 'Take the diagnostic'), ' to give your weaker domains more time in this plan.'),
    progress.diagnostic && h('p', {}, 'Lessons in domains below 50% in your diagnostic get more time. Domains at 80% or higher get less.'),
    h('ol', { class: 'weeks' }, plan.weeks.map((week, i) => h('li', {},
      h('h2', {}, i === 0 && plan.started ? 'This week' : `Week ${i + 1}`, h('span', { class: 'sheet-weight' }, ` ${shortDay(week.start)} to ${shortDay(week.end)}`)),
      week.items.length
        ? h('ul', {}, week.items.map(itemRow))
        : h('p', {}, plan.weeks.slice(i).every(({ items }) => !items.length) && !plan.left.length
          ? 'Spare time. Take mixed quizzes, clear your mistakes and retake weak topics.' : 'Continue the work of the week before. It finishes later.'),
      h('p', { class: 'plan-hours' }, week.items.length ? `${hoursText(week.minutes)} of new work, and about ${hoursText(weeklyHours * 60 * REVIEW_SHARE)} of daily reviews.` : '')))),
    plan.left.length > 0 && h('section', {}, h('h2', {}, `Does not fit before the exam (${plan.left.length})`), h('ul', {}, plan.left.map(itemRow))),
    h('details', { class: 'sources' }, h('summary', {}, 'How this is calculated'),
      h('p', {}, `One lesson with its check, cards and practice questions: ${MINUTES.lesson} minutes. One mock with its review: ${hoursText(MINUTES.mock)}. The official practice exam: ${hoursText(MINUTES.outsideExam)}. The final review: ${hoursText(MINUTES.finalReview)}. Daily reviews take ${REVIEW_SHARE * 100}% of your time. A calculated target date also has one spare week. These are estimates, not AWS numbers.`)));
}

export async function render(root, { page }) {
  const { objectives } = indexSyllabus(await loadSyllabus());
  const result = h('div', { class: 'plan', 'aria-live': 'polite' });
  const draw = () => result.replaceChildren(planView(buildPlan({ objectives, progress: store.get() }), store.get()));
  root.append(pageHeader(page.title, page.about), goalForm(objectives, draw), result);
  draw();
}
