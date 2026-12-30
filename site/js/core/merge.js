// Combines the progress of two devices. Pure functions, no page code.
//
// Nothing the learner did is lost, combining twice changes nothing, and both devices end with
// the same answers, reviews, mistakes, mocks, mini-mocks and notes, whichever one combines first.

/** Every key of both objects. `pick(a, b)` decides when both have it. */
function combine(mine, other, pick) {
  const result = { ...other };
  for (const [key, value] of Object.entries(mine)) result[key] = Object.hasOwn(other, key) ? pick(value, other[key]) : value;
  return result;
}
const union = (a = [], b = []) => [...new Set([...a, ...b])];
const earlier = (a, b) => (a && b ? (a < b ? a : b) : a ?? b ?? null);
/** Both lists in order of time, each entry once. */
function join(mine, other, keyOf, timeOf, pick = (a) => a) {
  const byKey = combine(...[mine, other].map((list) => Object.fromEntries(list.map((entry) => [keyOf(entry), entry]))), pick);
  return Object.values(byKey).sort((a, b) => timeOf(a).localeCompare(timeOf(b))); // answers of one mock have the same time and keep their order
}

/** The review done last. On the same day the one that comes back first, because it was the harder one. */
function review(a, b) {
  if (a.last !== b.last) return a.last > b.last ? a : b;
  if (a.due !== b.due) return a.due < b.due ? a : b;
  return (a.lapses ?? 0) >= (b.lapses ?? 0) ? a : b;
}

/** The newest mistake counts. It is fixed when one device fixed it after that. */
function mistake(a, b) {
  const newest = a.addedAt >= b.addedAt ? a : b;
  const fixes = [a.resolvedAt, b.resolvedAt].filter((time) => time && time >= newest.addedAt).sort();
  return { ...newest, resolvedAt: fixes[0] ?? null };
}

/** A repeated import must not add the same text again, so a note that contains the other one wins. */
function note(a, b) {
  if (a.includes(b.trim())) return a;
  if (b.includes(a.trim())) return b;
  return [a, b].sort().map((text) => text.trim()).join('\n\n');
}

/** Two results of one attempt: the one submitted first counts, with the reasons of both. */
function mockResult(a, b) {
  const first = a.submittedAt <= b.submittedAt ? a : b;
  const second = first === a ? b : a;
  return first.reasons || second.reasons ? { ...first, reasons: { ...second.reasons, ...first.reasons } } : first;
}

/**
 * @param mine  the progress of this device
 * @param other the progress in the file, checked by normalize() in store.js
 * @returns new progress. Theme, study goal and unfinished question sets stay as they are on this
 *   device. It takes the goal of the file only when it has none itself.
 */
export function mergeProgress(mine, other) {
  const mocks = join(mine.mocks, other.mocks, (mock) => `${mock.mockId} ${mock.startedAt ?? mock.submittedAt}`, (mock) => mock.submittedAt, mockResult);
  const minis = join(mine.minis, other.minis, (mini) => mini.startedAt, (mini) => mini.submittedAt, mockResult);
  /** The running one of this device, unless the other device finished it. */
  const stillRunning = (running, finished) => (running && finished.some((mock) => mock.mockId === running.mockId && mock.startedAt === running.startedAt) ? null : running);
  const hasGoal = mine.plan || mine.settings.examDate || mine.settings.weeklyHours;
  const sessions = { ...mine.sessions };
  const { labs, final48 } = other.sessions;
  if (labs) sessions.labs = combine(sessions.labs ?? {}, labs, union);
  if (final48) sessions.final48 = { done: union(sessions.final48?.done, final48.done) };
  const daily = [mine.daily, other.daily].filter(Boolean).sort((a, b) => String(b.day).localeCompare(String(a.day)));
  return structuredClone({
    ...mine,
    settings: hasGoal ? mine.settings : { ...mine.settings, examDate: other.settings.examDate, weeklyHours: other.settings.weeklyHours },
    plan: hasGoal ? mine.plan : other.plan,
    lessons: combine(mine.lessons, other.lessons, (a, b) => ({ ...a, completedAt: earlier(a.completedAt, b.completedAt) })),
    attempts: join(mine.attempts, other.attempts, (attempt) => `${attempt.at} ${attempt.itemId}`, (attempt) => attempt.at),
    reviews: combine(mine.reviews, other.reviews, review),
    mistakes: combine(mine.mistakes, other.mistakes, mistake),
    diagnostic: [mine.diagnostic, other.diagnostic].filter(Boolean).sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0] ?? null,
    sessions,
    daily: daily.length === 2 && daily[0].day === daily[1].day ? { ...daily[0], done: union(daily[0].done, daily[1].done) } : daily[0] ?? null,
    mocks,
    // A mock that runs on the other device is not copied: it would end here too, with fewer answers.
    mockInProgress: stillRunning(mine.mockInProgress, mocks),
    minis,
    miniInProgress: stillRunning(mine.miniInProgress, minis),
    notes: combine(mine.notes, other.notes, note),
    studyDays: union(mine.studyDays, other.studyDays).sort(),
    readChanges: union(mine.readChanges, other.readChanges),
    outsideExamPassedAt: earlier(mine.outsideExamPassedAt, other.outsideExamPassedAt),
    officialTests: {
      noSubscriptionAt: earlier(mine.officialTests.noSubscriptionAt, other.officialTests.noSubscriptionAt),
      results: combine(mine.officialTests.results, other.officialTests.results, (a, b) => (a.at >= b.at ? a : b)), // the last correction counts
    },
  });
}
