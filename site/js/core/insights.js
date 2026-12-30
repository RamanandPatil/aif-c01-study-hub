// What the saved answers say about the learner: can "Sure" be trusted, and what changed since the
// diagnostic. Pure functions, no page code. They only read what recordAnswer() in review.js saved.

import { domainOf, taskOf } from './ids.js';
import { UNCOUNTED_SOURCES } from './review.js';
import { percent } from './scoring.js';

const byTime = (a, b) => a.at.localeCompare(b.at);
const score = (attempts) => {
  const correct = attempts.filter((attempt) => attempt.correct).length;
  return { correct, total: attempts.length, percent: percent(correct, attempts.length) };
};

// --- Confidence ------------------------------------------------------------------------

/** Only the newest answers of each task count, so a gap that was closed leaves the report. */
export const CONFIDENCE_WINDOW = 30;
/** Fewer "Sure" answers say nothing about a task. */
export const SURE_NEEDED = 5;
/** Share of "Sure" answers that must be right: from TRUST on you can trust it, below OVER you are too sure. */
export const TRUST = 90;
export const OVER = 80;

/** 'few' | 'trust' | 'check' | 'over' */
export function sureLevel({ total, percent: share }) {
  if (total < SURE_NEEDED) return 'few';
  return share >= TRUST ? 'trust' : share >= OVER ? 'check' : 'over';
}

/**
 * How often "Sure", "Unsure" and "Guess" were right, in total and for each task.
 * A full mock and a mini-mock do not ask for confidence, so they are not in it.
 * @param tasks [{ id, title }]
 * @returns {{total:number, sure:object, unsure:object, guess:object,
 *   tasks: {id, title, sure, level, wrong: number, objectives: [objectiveId, number][]}[]}}
 *   tasks: only tasks with an answer. First the ones where the learner was sure but wrong, most often on top.
 */
export function confidenceReport(attempts, tasks) {
  const known = new Map(tasks.map((task) => [task.id, []]));
  for (const attempt of attempts) {
    if (!['sure', 'unsure', 'guess'].includes(attempt.confidence) || UNCOUNTED_SOURCES.includes(attempt.source)) continue;
    known.get(taskOf(attempt.objectiveId))?.push(attempt);
  }
  const used = [];
  const rows = tasks.flatMap(({ id, title }) => {
    const recent = known.get(id).sort(byTime).slice(-CONFIDENCE_WINDOW);
    used.push(...recent);
    if (!recent.length) return [];
    const sure = recent.filter((attempt) => attempt.confidence === 'sure');
    const missed = {};
    for (const attempt of sure) if (!attempt.correct) missed[attempt.objectiveId] = (missed[attempt.objectiveId] ?? 0) + 1;
    const result = score(sure);
    return [{
      id, title, sure: result, level: sureLevel(result), wrong: result.total - result.correct,
      objectives: Object.entries(missed).sort(([a, n], [b, m]) => m - n || a.localeCompare(b)),
    }];
  });
  const of = (confidence) => score(used.filter((attempt) => attempt.confidence === confidence));
  return {
    total: used.length, sure: of('sure'), unsure: of('unsure'), guess: of('guess'),
    tasks: rows.sort((a, b) => b.wrong - a.wrong || (a.wrong ? a.sure.percent - b.sure.percent : 0) || a.id.localeCompare(b.id)),
  };
}

// --- Before and now ----------------------------------------------------------------------

/** The newest answers of a domain that make its score of today, and the fewest that give one. */
export const NOW_WINDOW = 20;
export const NOW_NEEDED = 10;
/** A smaller difference can be chance: the diagnostic has only 3 to 5 questions for each domain. */
export const REAL_CHANGE = 10;

/** The first answer to each question, oldest first. A repeat also tests the memory of the question itself. */
export function firstAnswers(attempts) {
  const seen = new Set();
  return [...attempts].sort(byTime).filter(({ itemId }) => !seen.has(itemId) && seen.add(itemId));
}

/**
 * The diagnostic score of each domain next to the score of today. Both use only questions that the
 * learner saw for the first time. The check in a lesson does not count: it comes right after reading.
 * @param domains the domains of syllabus.json
 * @returns {{before: number|null, now: number|null, domains:
 *   {id, title, before: object|null, now: object, enough: boolean, change: number|null}[]}}
 *   now (in total): weighted like the exam. null until every domain has enough answers.
 */
export function beforeAndNow(progress, domains) {
  const { diagnostic } = progress;
  const fresh = firstAnswers(progress.attempts).filter((attempt) => !['diagnostic', 'check', ...UNCOUNTED_SOURCES].includes(attempt.source)
    && (!diagnostic || attempt.at > diagnostic.completedAt));
  const rows = domains.map(({ id, title, weight }) => {
    const number = Number(id.slice(1));
    const now = score(fresh.filter((attempt) => domainOf(attempt.objectiveId) === number).slice(-NOW_WINDOW));
    const before = diagnostic?.byDomain[number] ?? null;
    const enough = now.total >= NOW_NEEDED;
    return { id, title, weight, before, now, enough, change: before && enough ? Math.round(now.percent - before.percent) : null };
  });
  const weights = rows.reduce((sum, row) => sum + row.weight, 0);
  return {
    before: diagnostic?.percent ?? null,
    now: rows.every((row) => row.enough) ? Math.floor(rows.reduce((sum, row) => sum + row.now.percent * row.weight, 0) / weights) : null,
    domains: rows,
  };
}
