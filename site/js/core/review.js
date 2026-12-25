// Spaced review and mastery rules (docs/SPEC.md, "Memory system"). Pure functions.
// First version. Owner after FOUNDATION: ENGINE.

import { addDays, dayString, daysBetween } from './dates.js';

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

/** IDs due today or earlier, oldest first. */
export function dueItems(reviews, today = dayString()) {
  return Object.entries(reviews)
    .filter(([, record]) => record.due <= today)
    .sort(([, a], [, b]) => a.due.localeCompare(b.due))
    .map(([id]) => id);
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
