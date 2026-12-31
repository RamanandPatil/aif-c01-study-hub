// Combines the progress of two devices. Pure functions, no page code.
//
// Nothing the learner did is lost, combining twice changes nothing, and both devices end with
// the same answers, reviews, mistakes, mocks and notes, whichever one combines first.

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

/** What was done on one day: the later day counts, and the same day is added together. `key` is the list. */
function sameDay(a, b, key) {
  if (!a || !b) return a ?? b;
  if (a.day !== b.day) return a.day > b.day ? a : b;
  return { ...a, [key]: union(a[key], b[key]) };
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
  const running = mine.mockInProgress;
  const finished = running && mocks.some((mock) => mock.mockId === running.mockId && mock.startedAt === running.startedAt);
  const hasGoal = mine.plan || mine.settings.examDate || mine.settings.weeklyHours;
  const sessions = { ...mine.sessions };
  const { labs, final48 } = other.sessions;
  if (labs) sessions.labs = combine(sessions.labs ?? {}, labs, union);
  if (final48) sessions.final48 = { done: union(sessions.final48?.done, final48.done) };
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
    daily: sameDay(mine.daily, other.daily, 'done'),
    newCards: sameDay(mine.newCards, other.newCards, 'ids'),
    mocks,
    // A mock that runs on the other device is not copied: it would end here too, with fewer answers.
    mockInProgress: finished ? null : running,
    notes: combine(mine.notes, other.notes, note),
    studyDays: union(mine.studyDays, other.studyDays).sort(),
    readChanges: union(mine.readChanges, other.readChanges),
    outsideExamPassedAt: earlier(mine.outsideExamPassedAt, other.outsideExamPassedAt),
    officialTests: combine(mine.officialTests, other.officialTests, (a, b) => (JSON.stringify([b.day, b]) > JSON.stringify([a.day, a]) ? b : a)), // the newest
    noSubscription: mine.noSubscription || other.noSubscription,
  });
}
