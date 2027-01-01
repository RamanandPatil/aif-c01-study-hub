// Spaced review and mastery rules (docs/SPEC.md, "Memory system"). Pure functions.
// Owner: ENGINE.
//
// Functions that start with `record` or `complete` change the progress object they
// get, so call them inside store.update():
//   store.update((p) => { recordAnswer(p, { question, selected, confidence, source: 'practice' }); });

import { addDays, dayString, daysBetween } from './dates.js';
import { ID_PATTERNS, mainObjective } from './ids.js';
import { isCorrect, shuffle } from './scoring.js';

/** The study goal until the learner saves one. `days`: from start to target. A test checks that it fits the plan. */
export const DEFAULT_GOAL = { weeklyHours: 3, days: 282 };

/**
 * The study goal: { startDate, weeklyHours, examDate, autoTarget, entered }. Read it here, not
 * in progress.settings, because nothing is saved there until the learner saves a goal.
 *   autoTarget: the site calculates the target date. false: the learner chose it.
 *   entered: what the learner typed, so that switching autoTarget loses nothing:
 *     { hours, date: chosen exam date or null, keepHours: with a chosen date, use `hours` and do not calculate them }
 * Without a saved goal the plan starts on the first day of study. Before that it starts today.
 */
export function goalOf(progress, today = dayString()) {
  const { examDate, weeklyHours } = progress.settings;
  const saved = progress.plan;
  const autoTarget = saved?.autoTarget ?? !examDate;
  const hours = weeklyHours ?? DEFAULT_GOAL.weeklyHours;
  let startDate = saved?.startDate ?? progress.studyDays.reduce((first, day) => (day < first ? day : first), today);
  // An exam date saved before start dates existed can be today or earlier.
  if (!saved && examDate && examDate <= startDate) startDate = addDays(examDate, -1);
  return {
    startDate, weeklyHours: hours, autoTarget,
    examDate: examDate ?? addDays(startDate, DEFAULT_GOAL.days),
    entered: saved?.entered ?? { hours, date: autoTarget ? null : examDate, keepHours: !autoTarget },
  };
}

/** Days to wait after each successful review. */
export const GAPS = [1, 3, 7, 14, 30];

/**
 * A review record: { step, due, last }
 *   step: position in GAPS   due, last: 'YYYY-MM-DD'
 *
 * again: back to day 1    hard: repeat the current gap
 * good:  next gap         easy: skip one gap
 *
 * @param {{step:number, due:string, last:string}|null} record null for a new item
 * @param {'again'|'hard'|'good'|'easy'} grade
 * @param {{today?:string, examDate?:string|null}} options
 */
export function nextReview(record, grade, { today = dayString(), examDate = null } = {}) {
  const move = { hard: 0, good: 1, easy: 2 }[grade];
  if (move === undefined && grade !== 'again') throw new Error(`Unknown grade: ${grade}`);
  const current = record ? record.step : -1;
  const step = grade === 'again' ? 0 : Math.min(Math.max(current + move, 0), GAPS.length - 1);
  return { step, due: addDays(today, gapBeforeExam(GAPS[step], today, examDate)), last: today };
}

/**
 * Shortens a gap when the exam is close: never more than half of the days left,
 * so each item comes back at least once more before the exam.
 */
export function gapBeforeExam(gap, today, examDate) {
  if (!examDate) return gap;
  const daysLeft = daysBetween(today, examDate);
  return daysLeft <= 0 ? gap : Math.min(gap, Math.max(1, Math.floor(daysLeft / 2)));
}

/** Turns a question result into a grade. A correct guess counts as weak. */
export function gradeFromAnswer({ correct, confidence }) {
  if (!correct || confidence === 'guess') return 'again';
  return confidence === 'unsure' ? 'hard' : 'good';
}

/**
 * The day an item is due. A review saved before the exam date was set, or before it
 * moved closer, comes forward so that it still happens before the exam.
 */
export function dueOn(record, examDate = null) {
  if (!examDate) return record.due;
  const soonest = addDays(record.last, gapBeforeExam(GAPS[record.step], record.last, examDate));
  return soonest < record.due ? soonest : record.due;
}

/** IDs due today or earlier, oldest first. */
export function dueItems(reviews, today = dayString(), examDate = null) {
  return Object.entries(reviews)
    .map(([id, record]) => [id, dueOn(record, examDate)])
    .filter(([, due]) => due <= today)
    .sort(([, a], [, b]) => a.localeCompare(b))
    .map(([id]) => id);
}

/**
 * The review record after a grade. Only a review that is due moves an item forward:
 * answering it five times in one evening is not five reviews. 'again' always counts.
 * `lapses` counts how often the item went back to day 1.
 */
export function applyReview(record, grade, { today = dayString(), examDate = null } = {}) {
  if (record && grade !== 'again' && dueOn(record, examDate) > today) return record;
  const lapses = (record?.lapses ?? 0) + (grade === 'again' ? 1 : 0);
  return { ...nextReview(record, grade, { today, examDate }), lapses };
}

/** Sources that never count towards mastery or readiness. */
export const UNCOUNTED_SOURCES = ['beyond'];

/** Attempts on one objective that count, oldest first. */
export function countedAttempts(progress, objectiveId) {
  return progress.attempts
    .filter((attempt) => attempt.objectiveId === objectiveId && !UNCOUNTED_SOURCES.includes(attempt.source))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Mastered = lesson complete, last 5 answers at least 90% correct with no
 * guesses, and one correct answer 7 or more days after the lesson.
 * @returns {{state:'empty'|'part'|'full', lessonDone:boolean, recentOk:boolean, laterReviewOk:boolean}}
 */
export function mastery(progress, objectiveId) {
  const lesson = progress.lessons[objectiveId];
  const lessonDone = Boolean(lesson?.completedAt);
  const attempts = countedAttempts(progress, objectiveId);
  const recent = attempts.slice(-5);
  const recentOk = recent.length === 5
    && recent.every((attempt) => attempt.confidence !== 'guess')
    && recent.filter((attempt) => attempt.correct).length / 5 >= 0.9;
  const lessonDay = lessonDone ? dayString(new Date(lesson.completedAt)) : null;
  const laterReviewOk = lessonDone && attempts.some((attempt) =>
    attempt.correct && attempt.confidence !== 'guess'
    && daysBetween(lessonDay, dayString(new Date(attempt.at))) >= 7);
  const mastered = lessonDone && recentOk && laterReviewOk;
  return {
    state: mastered ? 'full' : lessonDone || attempts.length ? 'part' : 'empty',
    lessonDone, recentOk, laterReviewOk,
  };
}

// --- Recording what the learner did ----------------------------------------------

function markStudied(progress, today) {
  if (!progress.studyDays.includes(today)) progress.studyDays.push(today);
}

const isWeak = (attempt) => !attempt.correct || attempt.confidence === 'guess';

/**
 * Saves one answer: the attempt, the mistake list and the next review.
 * A wrong or guessed answer opens a mistake. It is fixed by a correct answer that is
 * not a guess, given to another question (`retestOf`), or to the same question on a
 * later day. The same question on the same day only tests short-term memory.
 *
 * Only practice questions come back for spaced review. Mock and diagnostic questions
 * are never used twice.
 * @param {{question:object, selected:string[], confidence?:string|null, source:string, retestOf?:string|null}} answer
 */
export function recordAnswer(progress, { question, selected, confidence = null, source, retestOf = null }, now = new Date()) {
  const at = now.toISOString();
  const today = dayString(now);
  const attempt = {
    itemId: question.id, objectiveId: mainObjective(question), source,
    correct: isCorrect(question, selected), confidence, at,
  };
  progress.attempts.push(attempt);
  markStudied(progress, today);
  if (UNCOUNTED_SOURCES.includes(source)) return attempt;

  const mistakes = progress.mistakes;
  const open = (id) => Object.hasOwn(mistakes, id) && !mistakes[id].resolvedAt;
  if (isWeak(attempt)) {
    mistakes[question.id] = {
      objectiveId: attempt.objectiveId, addedAt: at, resolvedAt: null,
      kind: attempt.correct ? 'guess' : 'wrong', selected: [...selected],
    };
  } else {
    if (open(question.id) && dayString(new Date(mistakes[question.id].addedAt)) < today) mistakes[question.id].resolvedAt = at;
    if (retestOf && retestOf !== question.id && open(retestOf)) mistakes[retestOf].resolvedAt = at;
  }
  if (ID_PATTERNS.question.test(question.id)) {
    progress.reviews[question.id] = applyReview(progress.reviews[question.id] ?? null, gradeFromAnswer(attempt),
      { today, examDate: goalOf(progress, today).examDate });
  }
  return attempt;
}

/** Saves the grade of one flashcard. */
export function recordCard(progress, cardId, grade, now = new Date()) {
  const today = dayString(now);
  if (!progress.reviews[cardId]) {
    if (progress.newCards?.day !== today) progress.newCards = { day: today, ids: [] };
    progress.newCards.ids.push(cardId);
  }
  progress.reviews[cardId] = applyReview(progress.reviews[cardId] ?? null, grade, { today, examDate: goalOf(progress, today).examDate });
  markStudied(progress, today);
}

/** A lesson keeps its first completion date, because mastery counts 7 days from it. */
export function completeLesson(progress, objectiveId, now = new Date()) {
  progress.lessons[objectiveId] ??= { completedAt: now.toISOString() };
  markStudied(progress, dayString(now));
}

// --- Choosing what to study --------------------------------------------------------

/** Below this share of strong answers, an objective is weak. */
export const WEAK_BELOW = 0.8;

/** Share of the last 5 answers that were correct and not a guess, 0 to 1. null when never tested. */
export function strength(progress, objectiveId) {
  const recent = countedAttempts(progress, objectiveId).slice(-5);
  return recent.length ? recent.filter((attempt) => !isWeak(attempt)).length / recent.length : null;
}

/** Tested objectives that need work, weakest first: [{ id, strength }]. */
export function weakObjectives(progress, objectiveIds) {
  return objectiveIds
    .map((id) => ({ id, strength: strength(progress, id) }))
    .filter((entry) => entry.strength !== null && entry.strength < WEAK_BELOW)
    .sort((a, b) => a.strength - b.strength);
}

/** Objectives studied on an earlier day. The daily recall questions come from these. */
export function olderObjectives(progress, today = dayString()) {
  const ids = new Set();
  const earlier = (at) => dayString(new Date(at)) < today;
  for (const [id, lesson] of Object.entries(progress.lessons)) if (lesson.completedAt && earlier(lesson.completedAt)) ids.add(id);
  for (const attempt of progress.attempts) {
    if (attempt.source !== 'diagnostic' && !UNCOUNTED_SOURCES.includes(attempt.source) && earlier(attempt.at)) ids.add(attempt.objectiveId);
  }
  return [...ids].sort();
}

/** After the first week of study, quizzes mix in older topics. */
export function mixingStarted(progress, today = dayString()) {
  const first = [...progress.studyDays].sort()[0];
  return Boolean(first) && daysBetween(first, today) >= 7;
}

/** Changes the order so that the same objective does not come twice in a row, where possible. */
export function interleave(items) {
  const left = [...items];
  const result = [];
  while (left.length) {
    const last = result.length ? mainObjective(result.at(-1)) : null;
    const next = left.findIndex((item) => mainObjective(item) !== last);
    result.push(...left.splice(Math.max(next, 0), 1));
  }
  return result;
}

/** Picks questions: due for review first, then new ones, then the ones seen longest ago. */
export function pickQuestions(pool, count, { progress, today = dayString(), random = Math.random }) {
  const due = new Set(dueItems(progress.reviews, today, goalOf(progress, today).examDate));
  const lastSeen = {};
  for (const { itemId, at } of progress.attempts) if (!(lastSeen[itemId] > at)) lastSeen[itemId] = at;
  const rank = ({ id }) => (due.has(id) ? 0 : lastSeen[id] ? 2 : 1);
  const picked = shuffle(pool, random)
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? lastSeen[a.id].localeCompare(lastSeen[b.id]) : 0))
    .slice(0, count);
  return interleave(shuffle(picked, random));
}

/** True when there is progress to lose and the last backup is 7 or more days old. */
export function backupDue(progress, today = dayString()) {
  const since = progress.lastExportAt ? dayString(new Date(progress.lastExportAt)) : [...progress.studyDays].sort()[0];
  const studiedSince = progress.studyDays.some((day) => day >= (since ?? day));
  return Boolean(since) && studiedSince && daysBetween(since, today) >= 7;
}
