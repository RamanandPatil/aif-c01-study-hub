// The mini-mock: 20 practice questions at the speed of the exam. Pure functions, no page code.
//
// It runs in progress.miniInProgress, with the same fields as a mock (see js/pages/mock.js), and its
// result goes to progress.minis. It never goes to progress.mocks, so it cannot count towards readiness.

import { domainOf, mainObjective } from './ids.js';
import { interleave, recordAnswer } from './review.js';
import { mockDeadline, scoreQuestions, shuffle } from './scoring.js';

/** Takes the place of 'mock-1' in titles and links. */
export const MINI_ID = 'mini';
export const MINI_QUESTIONS = 20;
/** 90 minutes for 65 questions are 27.7 minutes for 20. */
export const MINI_MINUTES = 28;

/** How many questions each domain gets: { 1: 4, 2: 5, 3: 5, 4: 3, 5: 3 } for 20. The largest remainders round up. */
export function domainShares(domains, total = MINI_QUESTIONS) {
  const all = domains.reduce((sum, domain) => sum + domain.weight, 0);
  const exact = domains.map((domain) => ({ number: Number(domain.id.slice(1)), share: (domain.weight * total) / all }));
  const shares = Object.fromEntries(exact.map(({ number, share }) => [number, Math.floor(share)]));
  const left = total - Object.values(shares).reduce((sum, n) => sum + n, 0);
  exact.sort((a, b) => (b.share % 1) - (a.share % 1) || a.number - b.number).slice(0, left).forEach(({ number }) => { shares[number] += 1; });
  return shares;
}

/** Questions split like the exam: first the ones never seen, then the ones seen longest ago. */
export function pickMini(pool, domains, attempts, random = Math.random) {
  const lastSeen = {};
  for (const { itemId, at } of attempts) if (!(lastSeen[itemId] > at)) lastSeen[itemId] = at;
  const ranked = shuffle(pool, random).sort((a, b) => (lastSeen[a.id] ?? '').localeCompare(lastSeen[b.id] ?? ''));
  const picked = Object.entries(domainShares(domains)).flatMap(([number, n]) =>
    ranked.filter((question) => domainOf(mainObjective(question)) === Number(number)).slice(0, n));
  return interleave(shuffle(picked, random));
}

export function newMini(questions, attempts, now = new Date()) {
  const known = new Set(attempts.map((attempt) => attempt.itemId));
  return {
    mockId: MINI_ID, startedAt: now.toISOString(), minutes: MINI_MINUTES, ids: questions.map((question) => question.id), seed: `${now.getTime()}-${Math.random()}`,
    index: 0, answers: {}, flagged: [], times: {}, seenBefore: questions.filter((question) => known.has(question.id)).length,
  };
}

/**
 * Marks the running mini-mock and saves it. Call inside store.update(). Does nothing when that one is no
 * longer running. Its answers count like practice answers: for mistakes, reviews and mastery.
 */
export function submitMini(progress, startedAt, questions, now = new Date()) {
  const attempt = progress.miniInProgress;
  if (attempt?.startedAt !== startedAt) return null;
  const deadline = mockDeadline(attempt);
  const end = new Date(Math.min(Math.max(now.getTime(), Date.parse(startedAt)), deadline));
  const asked = attempt.ids.map((id) => questions.find((question) => question.id === id)).filter(Boolean);
  const { correct, total, percent, byDomain } = scoreQuestions(asked, attempt.answers);
  for (const question of asked) {
    recordAnswer(progress, { question, selected: attempt.answers[question.id] ?? [], confidence: null, source: 'practice' }, end);
  }
  const { index, ...kept } = attempt;
  const result = { ...kept, submittedAt: end.toISOString(), timedOut: now.getTime() >= deadline, correct, total, percent, byDomain };
  progress.minis.push(result);
  progress.miniInProgress = null;
  return result;
}
