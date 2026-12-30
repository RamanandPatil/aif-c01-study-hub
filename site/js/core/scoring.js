// Marking of questions, quizzes and mocks. Pure functions.
// Owner: EXAM-UI.
// Raw marks and percentages only: AWS does not publish how raw marks become the
// scaled score, so nothing here converts them.

import { domainOf, mainObjective } from './ids.js';

/** Multiple response is all or nothing. A blank is wrong. */
export function isCorrect(question, selected) {
  const chosen = new Set(selected ?? []);
  return chosen.size === question.correct.length && question.correct.every((id) => chosen.has(id));
}

/** 13 of 15 -> 86.7. Never rounds up across a pass line: 89.96 stays below 90. */
export const percent = (correct, total) => (total === 0 ? 0 : Math.floor((correct / total) * 1000) / 10);

/**
 * @param questions list of questions
 * @param answers   { [questionId]: [optionId, ...] }
 * @returns {{correct, total, percent, byDomain: {[domain]: {correct, total, percent}}, results: {[id]: boolean}}}
 */
export function scoreQuestions(questions, answers) {
  const byDomain = {};
  const results = {};
  let correct = 0;
  for (const question of questions) {
    const right = isCorrect(question, answers[question.id]);
    results[question.id] = right;
    const domain = byDomain[domainOf(mainObjective(question))] ??= { correct: 0, total: 0, percent: 0 };
    domain.total += 1;
    if (right) { domain.correct += 1; correct += 1; }
  }
  for (const domain of Object.values(byDomain)) domain.percent = percent(domain.correct, domain.total);
  return { correct, total: questions.length, percent: percent(correct, questions.length), byDomain, results };
}

/** A shuffled copy. Pass your own `random` to repeat the same order after a refresh. */
export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// --- Mock exam --------------------------------------------------------------------
// The clock works from the start time, never from a counter: a phone that locks or a
// tab that sleeps stops counters, but not the time of day.

/** When the attempt ends, in milliseconds. */
export const mockDeadline = ({ startedAt, minutes }) => Date.parse(startedAt) + minutes * 60_000;

/** Whole seconds left, from 0 to the full time. */
export function secondsLeft(attempt, now = Date.now()) {
  const left = Math.ceil((mockDeadline(attempt) - now) / 1000);
  return Math.min(Math.max(left, 0), attempt.minutes * 60);
}

/** 5400 -> '90:00' */
export const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** An exam gives about 83 seconds for each question. One that takes longer than this costs time for others. */
export const SLOW_SECONDS = 120;

/**
 * The pace of an attempt: { median, slow: [{ id, seconds, right }], slowRight }, slowest first.
 * null when the times were not measured.
 */
export function paceOfAttempt({ seconds }, results) {
  const times = Object.entries(seconds ?? {}).filter(([id, value]) => id in results && value > 0).map(([id, value]) => ({ id, seconds: Math.round(value), right: results[id] }))
    .sort((a, b) => b.seconds - a.seconds);
  if (!times.length) return null;
  const slow = times.filter((entry) => entry.seconds > SLOW_SECONDS);
  return { median: times[Math.floor(times.length / 2)].seconds, slow, slowRight: slow.filter((entry) => entry.right).length };
}

/** 'empty' | 'part' (too few or too many options) | 'full' */
export function answerState(question, selected = []) {
  if (!selected.length) return 'empty';
  return selected.length === question.correct.length ? 'full' : 'part';
}

/**
 * A first guess at why a question went wrong. The learner can correct it.
 * @param serviceNames short service names, such as ['Bedrock', 'Lex']
 * @returns {'blank'|'misread'|'confused'|'gap'}
 */
export function suggestReason(question, selected = [], serviceNames = []) {
  if (!selected.length) return 'blank';
  if (answerState(question, selected) === 'part') return 'misread';
  const namesIn = (ids) => {
    const text = question.options.filter((option) => ids.includes(option.id)).map((option) => option.text).join(' ');
    return serviceNames.filter((name) => new RegExp(`\\b${name.replace(/[^\w ]/g, '\\$&')}\\b`).test(text));
  };
  const right = namesIn(question.correct.filter((id) => !selected.includes(id)));
  const wrong = namesIn(selected.filter((id) => !question.correct.includes(id)));
  if (question.style === 'comparison' || (right.length && wrong.some((name) => !right.includes(name)))) return 'confused';
  return /\b(NOT|LEAST|EXCEPT)\b/.test(question.stem) ? 'misread' : 'gap';
}
