// The readiness gate (docs/SPEC.md, "Readiness gate"). Pure functions.
// Owner: EXAM-UI.

import { countedAttempts, goalOf } from './review.js';

export const MOCKS_NEEDED = 3;
export const MOCK_QUESTIONS = 65;
export const MOCK_PASS = 90;
export const DOMAIN_PASS = 85;
/** `detail` names this many weak domains. `missing` has all of them. */
export const SHOWN_POINTS = 3;

/** The first full attempt of each mock, oldest first. Only these count. */
export function firstAttempts(mocks) {
  const seen = new Set();
  return [...mocks]
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    .filter((mock) => !seen.has(mock.mockId) && seen.add(mock.mockId))
    .filter((mock) => mock.total === MOCK_QUESTIONS);
}

/** An unread exam change that is, or may be, live by the exam date. */
export function blockingChanges(changes, readChanges, examDate) {
  return changes.filter((change) => change.kind === 'exam'
    && !readChanges.includes(change.id)
    && (!examDate || !change.effectiveDate || change.effectiveDate <= examDate));
}

/**
 * @param progress     the saved progress (store.get())
 * @param objectiveIds all objective IDs in the syllabus
 * @param changes      `entries` from changelog.json
 * @returns {{ready:boolean, gates:{id:string, label:string, passed:boolean, detail:string, missing:string[]}[]}}
 *   missing: every open point of the gate, for the Progress page. Objective IDs for 'coverage', change IDs for 'changes'.
 */
export function checkReadiness({ progress, objectiveIds, changes }) {
  const recent = firstAttempts(progress.mocks).slice(-MOCKS_NEEDED);
  const good = recent.filter((mock) => mock.percent >= MOCK_PASS).length;
  const name = (mock) => mock.mockId.replace(/^mock-/, 'Mock exam ');
  const weak = recent.flatMap((mock) => [1, 2, 3, 4, 5]
    .filter((domain) => (mock.byDomain?.[domain]?.percent ?? 0) < DOMAIN_PASS)
    .map((domain) => `${name(mock)}, D${domain}: ${mock.byDomain?.[domain]?.percent ?? 0}%`));
  const untouched = objectiveIds.filter((id) =>
    !progress.lessons[id]?.completedAt || countedAttempts(progress, id).length === 0);
  // A mistake on an objective that AWS removed can never be retested, so it must not block.
  const known = new Set(objectiveIds);
  const open = Object.values(progress.mistakes).filter((mistake) => !mistake.resolvedAt && known.has(mistake.objectiveId)).length;
  const unread = blockingChanges(changes, progress.readChanges, goalOf(progress).examDate);
  const enough = recent.length === MOCKS_NEEDED;

  const gates = [
    {
      id: 'mocks', label: '3 new full mocks in a row at 90% or higher', passed: enough && good === MOCKS_NEEDED,
      detail: enough ? `${good} of your last 3 first attempts reached 90%.` : `${recent.length} of 3 mocks taken.`,
      missing: recent.filter((mock) => mock.percent < MOCK_PASS).map((mock) => `${name(mock)}: ${mock.percent}%`),
    },
    {
      id: 'domains', label: 'No domain below 85% in those mocks', passed: enough && weak.length === 0,
      detail: weak.length ? `Below 85%: ${weak.slice(0, SHOWN_POINTS).join('; ')}${weak.length > SHOWN_POINTS ? `; and ${weak.length - SHOWN_POINTS} more` : ''}.` : enough ? 'Every domain is at 85% or higher.' : `${recent.length} of 3 mocks taken.`,
      missing: weak,
    },
    {
      id: 'coverage', label: 'Every objective taught and tested', passed: objectiveIds.length > 0 && untouched.length === 0,
      detail: untouched.length ? `${untouched.length} left: ${untouched.slice(0, 5).join(', ')}${untouched.length > 5 ? ' and more' : ''}.` : 'All objectives are covered.',
      missing: untouched,
    },
    {
      id: 'mistakes', label: 'Every mistake answered correctly on a retest', passed: open === 0,
      detail: open ? `${open} still open.` : 'No open mistakes.',
      missing: [],
    },
    {
      id: 'outside', label: 'Passed an outside practice exam', passed: Boolean(progress.outsideExamPassedAt),
      detail: progress.outsideExamPassedAt ? 'Ticked.' : 'Take the official practice exam on AWS Skill Builder, then tick this.',
      missing: [],
    },
    {
      id: 'changes', label: 'No unread exam change', passed: unread.length === 0,
      detail: unread.length ? `${unread.length} to read.` : 'You have read every change.',
      missing: unread.map((change) => change.id),
    },
  ];
  return { ready: gates.every((gate) => gate.passed), gates };
}
