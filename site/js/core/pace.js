// The pace in a mock or mini-mock: which questions took too long. Pure functions, no page code.
//
// While an exam runs, `times` in the attempt holds the milliseconds that each question was on the
// screen: { [questionId]: ms }. An attempt from before progress version 6 has no `times`, and then
// nothing is measured or reported, because half of the numbers would mislead.

import { answerState, isCorrect, mockDeadline } from './scoring.js';

/** A longer gap between two looks at the clock means that the device slept or the page was hidden. */
const SLEEP_MS = 5_000;
/** Slow: more than this many times the share of one question (1:23 in the exam, so slow from 2:05). */
export const SLOW_FACTOR = 1.5;
/** A wrong answer in less time than this was probably not read to the end. */
export const RUSHED_SECONDS = 20;

/** Adds up the time that one question is on the screen. `now` returns milliseconds. */
export function createStopwatch(now = Date.now) {
  let id = null;
  let last = 0;
  let spent = 0;
  return {
    /** Another question is on the screen, or null for none. Take the time of the last one first. */
    show(next) { id = next; last = now(); spent = 0; },
    /** Call it at least every second while the question is visible. */
    tick(visible = true) {
      const time = now();
      const gap = time - last;
      last = time;
      if (id !== null && visible && gap > 0 && gap <= SLEEP_MS) spent += gap;
    },
    get spent() { return id === null ? 0 : spent; },
    /** Moves the measured time into the attempt. Call it inside store.update(). */
    saveTo(attempt) {
      if (id !== null && spent > 0 && attempt.times) attempt.times[id] = (attempt.times[id] ?? 0) + spent;
      spent = 0;
    },
  };
}

/**
 * @param attempt   a finished mock or mini-mock
 * @param questions its questions, in the order of the attempt
 * @returns null when the time was not measured, else
 *   { target, limit, rows, slow, slowSeconds, slowRight, rushed, unopened, secondsLeft }, all times in seconds
 *   rows: { number, id, seconds, right }[]   slow: rows over the limit, longest first
 *   rushed: wrong answers given very fast    unopened: how many questions were never on the screen
 */
export function paceReport(attempt, questions) {
  if (!attempt.times || !questions.length) return null;
  const target = (attempt.minutes * 60) / (attempt.ids?.length || questions.length);
  const limit = target * SLOW_FACTOR;
  const answerOf = (question) => attempt.answers?.[question.id] ?? [];
  const rows = questions.map((question, i) => ({
    number: i + 1, id: question.id, seconds: Math.round((attempt.times[question.id] ?? 0) / 1000), right: isCorrect(question, answerOf(question)),
  }));
  const slow = rows.filter((row) => row.seconds > limit).sort((a, b) => b.seconds - a.seconds || a.number - b.number);
  return {
    target: Math.round(target), limit: Math.round(limit), rows, slow,
    slowSeconds: slow.reduce((sum, row) => sum + row.seconds, 0), slowRight: slow.filter((row) => row.right).length,
    rushed: rows.filter((row, i) => !row.right && row.seconds < RUSHED_SECONDS && answerState(questions[i], answerOf(questions[i])) !== 'empty').length,
    unopened: questions.filter((question) => !attempt.times[question.id]).length,
    secondsLeft: Math.max(0, Math.round((mockDeadline(attempt) - Date.parse(attempt.submittedAt)) / 1000)),
  };
}
