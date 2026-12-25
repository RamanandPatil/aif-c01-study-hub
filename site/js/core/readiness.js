// The readiness gate (docs/SPEC.md, "Readiness gate"). Pure functions.
// First version. Owner after FOUNDATION: EXAM-UI.

import { countedAttempts } from './review.js';

export const MOCKS_NEEDED = 3;
export const MOCK_QUESTIONS = 65;
export const MOCK_PASS = 90;
export const DOMAIN_PASS = 85;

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
 * @returns {{ready:boolean, gates:{id:string, label:string, passed:boolean, detail:string}[]}}
 */
export function checkReadiness({ progress, objectiveIds, changes }) {
  const recent = firstAttempts(progress.mocks).slice(-MOCKS_NEEDED);
  const good = recent.filter((mock) => mock.percent >= MOCK_PASS).length;
  const weak = recent.flatMap((mock) => [1, 2, 3, 4, 5]
    .filter((domain) => (mock.byDomain[domain]?.percent ?? 0) < DOMAIN_PASS)
    .map((domain) => `${mock.mockId} D${domain}`));
  const untouched = objectiveIds.filter((id) =>
    !progress.lessons[id]?.completedAt || countedAttempts(progress, id).length === 0);
  const open = Object.values(progress.mistakes).filter((mistake) => !mistake.resolvedAt).length;
  const unread = blockingChanges(changes, progress.readChanges, progress.settings.examDate);
  const enough = recent.length === MOCKS_NEEDED;

  const gates = [
    {
      id: 'mocks', label: '3 new full mocks in a row at 90% or higher', passed: enough && good === MOCKS_NEEDED,
      detail: enough ? `${good} of your last 3 first attempts reached 90%.` : `${recent.length} of 3 mocks taken.`,
    },
    {
      id: 'domains', label: 'No domain below 85% in those mocks', passed: enough && weak.length === 0,
      detail: weak.length ? `Below 85%: ${weak.join(', ')}.` : enough ? 'Every domain is at 85% or higher.' : `${recent.length} of 3 mocks taken.`,
    },
    {
      id: 'coverage', label: 'Every objective taught and tested', passed: objectiveIds.length > 0 && untouched.length === 0,
      detail: untouched.length ? `${untouched.length} left: ${untouched.slice(0, 5).join(', ')}${untouched.length > 5 ? ' and more' : ''}.` : 'All objectives are covered.',
    },
    {
      id: 'mistakes', label: 'Every mistake answered correctly on a retest', passed: open === 0,
      detail: open ? `${open} still open.` : 'No open mistakes.',
    },
    {
      id: 'outside', label: 'Passed an outside practice exam', passed: Boolean(progress.outsideExamPassedAt),
      detail: progress.outsideExamPassedAt ? 'Ticked.' : 'Take the official practice exam on AWS Skill Builder, then tick this.',
    },
    {
      id: 'changes', label: 'No unread exam change', passed: unread.length === 0,
      detail: unread.length ? `${unread.length} to read on the Updates page.` : 'You have read every change.',
    },
  ];
  return { ready: gates.every((gate) => gate.passed), gates };
}
