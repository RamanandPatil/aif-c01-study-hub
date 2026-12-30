// The readiness gate (docs/SPEC.md, "Readiness gate"). Pure functions.
// Owner: EXAM-UI.

import { MOCK_NUMBERS } from './data.js';
import { domainOf } from './ids.js';
import { countedAttempts, goalOf } from './review.js';
import { percent } from './scoring.js';

export const MOCKS_NEEDED = 3;
export const MOCK_QUESTIONS = 65;
export const MOCK_PASS = 90;
export const DOMAIN_PASS = 85;
/** The level between "learning" and "ready": the last 2 new mocks, with their domains counted together. */
export const TRACK_MOCKS = 2;
export const TRACK_PASS = 80;
export const TRACK_DOMAIN_PASS = 70;
/** `detail` names this many weak domains. `missing` has all of them. */
export const SHOWN_POINTS = 3;

const OTHER_TITLES = { mini: 'Mini-mock', 'pretest-1': 'Free pretest', 'pretest-2': 'Free practice exam' };
export const mockTitle = (mockId) => OTHER_TITLES[mockId] ?? mockId.replace(/^mock-/, 'Mock exam ');
const mockName = (mock) => mockTitle(mock.mockId);

/** The first full attempt of each mock, oldest first. Only these count. Mini-mocks and the free tests never do. */
export function firstAttempts(mocks) {
  const seen = new Set();
  return [...mocks]
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    .filter((mock) => !seen.has(mock.mockId) && seen.add(mock.mockId))
    .filter((mock) => mock.mockId.startsWith('mock-') && mock.total === MOCK_QUESTIONS);
}

/**
 * The domains below the minimum when the mocks are added together. One mock has only about
 * 9 questions in Domain 4 and in Domain 5: 2 mistakes there give 77%, too few to judge alone.
 * A mock without saved numbers for a domain counts as not passed.
 */
function weakDomains(mocks, domains) {
  return mocks.length === 0 ? [] : domains.flatMap((domain) => {
    const scores = mocks.map((mock) => mock.byDomain?.[domain]);
    const unknown = scores.findIndex((score) => !Number.isFinite(score?.correct) || !(score.total > 0));
    if (unknown >= 0) return [`D${domain}: no saved result in ${mockName(mocks[unknown])}`];
    const sum = (key) => scores.reduce((all, score) => all + score[key], 0);
    const [correct, total] = [sum('correct'), sum('total')];
    return percent(correct, total) < DOMAIN_PASS ? [`D${domain}: ${percent(correct, total)}% (${correct} of ${total})`] : [];
  });
}

/** The fewest new mocks that can still pass both mock checks: 3 for a new learner, 0 when they pass. `first`: from firstAttempts(). */
export function mocksNeeded(first, domains) {
  const recent = first.slice(-MOCKS_NEEDED);
  const row = recent.length - 1 - recent.findLastIndex((mock) => !(mock.percent >= MOCK_PASS));
  if (row < MOCKS_NEEDED) return MOCKS_NEEDED - row;
  return weakDomains(recent, domains).length ? 1 : 0;
}

/** Says it when the mocks that are left can no longer give 3 good ones in a row. Else ''. */
function moreMocks(first, domains) {
  const needed = mocksNeeded(first, domains);
  const left = Math.max(0, MOCK_NUMBERS.length - first.length);
  return needed <= left ? '' : ` You need ${needed} more in a row, and ${left ? `only ${left} new ${left === 1 ? 'mock is' : 'mocks are'}` : 'no new mock is'} left. Type new-mock in your Claude project to get another one.`;
}

/**
 * "On track": good enough to be calm, not yet the strict check. One mock has only 9 questions
 * in Domain 4 and in Domain 5, so one mock says little about a domain. Two mocks together say more.
 * @returns {{passed: boolean, checks: {label: string, passed: boolean, detail: string}[]}}
 */
export function checkTrack(mocks, domains) {
  const recent = firstAttempts(mocks).slice(-TRACK_MOCKS);
  const enough = recent.length === TRACK_MOCKS;
  const taken = `${recent.length} of ${TRACK_MOCKS} mocks taken.`;
  const low = recent.filter((mock) => mock.percent < TRACK_PASS);
  const together = (domain) => {
    const sum = (key) => recent.reduce((total, mock) => total + (mock.byDomain?.[domain]?.[key] ?? 0), 0);
    return percent(sum('correct'), sum('total'));
  };
  const weak = enough ? domains.map((domain) => [domain, together(domain)]).filter(([, value]) => value < TRACK_DOMAIN_PASS) : [];
  const checks = [
    {
      label: `Your last ${TRACK_MOCKS} new mocks at ${TRACK_PASS}% or higher`, passed: enough && low.length === 0,
      detail: `${enough ? '' : `${taken} `}${low.length ? `Below ${TRACK_PASS}%: ${low.map((mock) => `${mockName(mock)}, ${mock.percent}%`).join('; ')}.` : enough ? 'Both reached it.' : ''}`.trim(),
    },
    {
      label: `Every domain at ${TRACK_DOMAIN_PASS}% or higher in both mocks together`, passed: enough && domains.length > 0 && weak.length === 0,
      detail: !enough ? taken : weak.length ? `Below ${TRACK_DOMAIN_PASS}%: ${weak.map(([domain, value]) => `D${domain}, ${value}%`).join('; ')}.` : 'All of them reached it.',
    },
  ];
  return { passed: checks.every((check) => check.passed), checks };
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
 * @returns {{ready:boolean, level:'learning'|'on-track'|'ready', track:object, gates:{id:string, label:string, passed:boolean, detail:string, missing:string[]}[]}}
 *   missing: every open point of the gate, for the Progress page. Objective IDs for 'coverage', change IDs for 'changes'.
 */
export function checkReadiness({ progress, objectiveIds, changes }) {
  const first = firstAttempts(progress.mocks);
  const recent = first.slice(-MOCKS_NEEDED);
  const good = recent.filter((mock) => mock.percent >= MOCK_PASS).length;
  const domains = [...new Set(objectiveIds.map(domainOf))];
  const weak = weakDomains(recent, domains);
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
      detail: `${enough ? `${good} of your last 3 first attempts reached 90%.` : `${recent.length} of 3 mocks taken.`}${moreMocks(first, domains)}`,
      missing: recent.filter((mock) => mock.percent < MOCK_PASS).map((mock) => `${mockName(mock)}: ${mock.percent}%`),
    },
    {
      id: 'domains', label: 'No domain below 85% in those 3 mocks together', passed: enough && weak.length === 0,
      detail: weak.length ? `${enough ? '' : `${recent.length} of 3 mocks taken. `}Below 85%${enough ? '' : ' so far'}: ${weak.slice(0, SHOWN_POINTS).join('; ')}${weak.length > SHOWN_POINTS ? `; and ${weak.length - SHOWN_POINTS} more` : ''}.` : enough ? 'Every domain is at 85% or higher.' : `${recent.length} of 3 mocks taken.`,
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
      detail: progress.outsideExamPassedAt ? 'Ticked.' : progress.noSubscription
        ? 'Take a full practice exam from another source, then tick this. The free tests of this site do not count here, because they can have the same blind spots as the mocks.'
        : 'Take the official practice exam on AWS Skill Builder and enter the result below, or tick this for another outside exam.',
      missing: [],
    },
    {
      id: 'changes', label: 'No unread exam change', passed: unread.length === 0,
      detail: unread.length ? `${unread.length} to read.` : 'You have read every change.',
      missing: unread.map((change) => change.id),
    },
  ];
  const ready = gates.every((gate) => gate.passed);
  const track = checkTrack(progress.mocks, domains);
  return { ready, level: ready ? 'ready' : track.passed ? 'on-track' : 'learning', track, gates };
}
