// What the saved answers say about the learner: first answers apart from repeats, and
// how well "Sure", "Unsure" and "Guess" fit the results. Pure functions.
// Owner: EXAM-UI.

import { domainOf, ID_PATTERNS } from './ids.js';
import { UNCOUNTED_SOURCES } from './review.js';
import { percent } from './scoring.js';

const byTime = (a, b) => a.at.localeCompare(b.at);
const counts = (attempt) => !UNCOUNTED_SOURCES.includes(attempt.source);
const score = (attempts) => {
  const correct = attempts.filter((attempt) => attempt.correct).length;
  return { correct, total: attempts.length, percent: percent(correct, attempts.length) };
};

/** The first answer to each question, oldest first. A repeat may only test the memory of the question. */
export function firstAnswers(attempts) {
  const seen = new Set();
  return attempts.filter(counts).sort(byTime).filter(({ itemId }) => !seen.has(itemId) && seen.add(itemId));
}

/** Of these questions, the ones that were answered only one time so far. Call it after the answers are saved. */
export function newQuestions(attempts, ids) {
  const times = {};
  for (const { itemId } of attempts) times[itemId] = (times[itemId] ?? 0) + 1;
  return ids.filter((id) => times[id] === 1);
}

/** Score of the first answers in each domain: { [domain number]: { correct, total, percent } }. */
export function firstAnswersByDomain(attempts) {
  const domains = {}; // Object.groupBy is missing in Safari before 17.4
  for (const attempt of firstAnswers(attempts)) (domains[domainOf(attempt.objectiveId)] ??= []).push(attempt);
  return Object.fromEntries(Object.entries(domains).map(([domain, list]) => [domain, score(list)]));
}

export const LEVELS = ['sure', 'unsure', 'guess'];
/** Fewer answers than this say nothing reliable about a level. */
export const ENOUGH_ANSWERS = 20;
/** "Sure" should be right this often. */
export const SURE_TARGET = 90;
/** "Unsure" that is right this often means: trust yourself more. */
export const UNSURE_HIGH = 80;

/**
 * How often each level was right, from first answers only.
 * @returns {{levels: Record<'sure'|'unsure'|'guess', {correct, total, percent}>, verdicts: string[]}}
 */
export function confidenceReport(attempts) {
  const first = firstAnswers(attempts);
  const levels = Object.fromEntries(LEVELS.map((level) => [level, score(first.filter((attempt) => attempt.confidence === level))]));
  const { sure, unsure } = levels;
  const verdicts = [];
  if (sure.total >= ENOUGH_ANSWERS) {
    verdicts.push(sure.percent >= SURE_TARGET
      ? 'When you say Sure, you can trust it. In the exam, answer these questions and move on.'
      : `You say Sure too early: about ${Math.max(1, Math.round((100 - sure.percent) / 10))} in 10 of these answers are wrong. Before you say Sure, find the reason why each other option is wrong.`);
  }
  if (unsure.total >= ENOUGH_ANSWERS && unsure.percent >= UNSURE_HIGH) {
    verdicts.push('You know more than you think: most of your Unsure answers are right. In the exam, keep your first choice unless you find a clear reason to change it.');
  }
  return { levels, verdicts };
}

/**
 * Objectives with an answer that was sure and wrong, and is not fixed by a retest yet.
 * Most of them first, then the newest: [{ id, count }].
 */
export function sureButWrong(progress, objectiveIds) {
  const known = new Set(objectiveIds);
  const found = {};
  const questions = new Set();
  for (const attempt of [...progress.attempts].sort(byTime).reverse()) {
    const { itemId, objectiveId, at } = attempt;
    if (!counts(attempt) || attempt.correct || attempt.confidence !== 'sure' || !known.has(objectiveId) || questions.has(itemId)) continue;
    const mistake = Object.hasOwn(progress.mistakes, itemId) ? progress.mistakes[itemId] : null;
    if (!mistake || mistake.resolvedAt) continue;
    questions.add(itemId);
    found[objectiveId] ??= { id: objectiveId, count: 0, last: at };
    found[objectiveId].count += 1;
  }
  return Object.values(found).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).map(({ id, count }) => ({ id, count }));
}

/** Compare only when a domain has this many new answers after the diagnostic. */
export const ENOUGH_NOW = 10;
const NOW_ANSWERS = 20;

/** For each domain: the diagnostic score, and the score of the newest first answers after it (null when there are too few). */
export function beforeAndNow(progress, domains) {
  const { byDomain, completedAt } = progress.diagnostic;
  const later = firstAnswers(progress.attempts).filter((attempt) => attempt.source !== 'diagnostic' && !(completedAt && attempt.at < completedAt));
  return domains.map((domain) => {
    const now = later.filter(({ objectiveId }) => domainOf(objectiveId) === domain).slice(-NOW_ANSWERS);
    return { domain, before: byDomain[domain] ?? null, now: now.length >= ENOUGH_NOW ? score(now) : null };
  });
}

export const DOMAIN_TEST_PASS = 80;

/**
 * The domain test of one domain, from the saved answers. The first try is the score, because its
 * questions were new. `last` is the newest answer to each question, `tries` how often it was taken.
 * @returns {{first: {correct, total, percent}, last: {correct, total, percent}, tries: number, at: string}|null} null: not taken yet
 */
export function domainTestScore(attempts, domain) {
  const mine = attempts.filter(({ itemId, source }) => source === 'domain-test' && Number(itemId.match(ID_PATTERNS.domainTest)?.[1]) === domain).sort(byTime);
  if (!mine.length) return null;
  const byItem = {};
  for (const attempt of mine) (byItem[attempt.itemId] ??= []).push(attempt);
  const lists = Object.values(byItem);
  return {
    first: score(lists.map((list) => list[0])), last: score(lists.map((list) => list.at(-1))),
    tries: Math.max(...lists.map((list) => list.length)), at: mine[0].at,
  };
}
