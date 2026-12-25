// Marking of questions, quizzes and mocks. Pure functions.
// First version. Owner after FOUNDATION: EXAM-UI.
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
