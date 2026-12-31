// Saved progress, in localStorage. Owner: ENGINE.
//
// Change saved progress only through store.update(). To change the format, raise
// VERSION and add one step to MIGRATIONS. Never edit an old step.

import { addDays, dayString, daysBetween, isDay } from './dates.js';
import { ID_PATTERNS } from './ids.js';
import { mergeProgress } from './merge.js';
import { GAPS } from './review.js';

export const STORAGE_KEY = 'aifc01.progress';
const DAMAGED_KEY = `${STORAGE_KEY}.damaged`;
export const VERSION = 9;
/** Only in backup files, never in the saved progress. The backup of another study site has the same form. */
export const EXAM = 'AIF-C01';

/** Dates ending in `At` are ISO timestamps. `examDate` and `due` are 'YYYY-MM-DD'. */
export function emptyProgress() {
  return {
    version: VERSION,
    updatedAt: null,
    lastExportAt: null,
    settings: { examDate: null, weeklyHours: null, theme: 'system' },
    plan: null,         // { startDate, autoTarget, entered? }. null: the default goal. Read it with goalOf() in review.js
    lessons: {},        // { [objectiveId]: { completedAt } }
    attempts: [],       // [{ itemId, objectiveId, source, correct, confidence, at }]
                        //   source: check | practice | diagnostic | domain-test | mock | compare | beyond. A free pretest is a mock here
                        //   confidence: sure | unsure | guess | null
    reviews: {},        // { [itemId]: { step, due, last, lapses } }, see review.js
    mistakes: {},       // { [itemId]: { objectiveId, addedAt, resolvedAt, kind?: wrong | guess, selected? } }
    diagnostic: null,   // { completedAt, correct, total, percent, byDomain }
    sessions: {},       // unfinished question sets, so a refresh loses nothing: { quiz?, diagnostic?, domain1? to domain5? }.
                        // Also ticks and clues: { labs?: { [labId]: [text] }, memory?: { missed: [id] }, final48?: { done: [id] } }
    daily: null,        // { day, done: ['recall' | 'cards'] }, the steps of today's session
    newCards: null,     // { day, ids: [cardId] }, the flashcards first seen on that day, for the daily limit
    mocks: [],          // [{ mockId, startedAt, submittedAt, correct, total, percent, byDomain, answers, seconds? }]
                        //   mockId: mock-<n>, mini for a mini-mock, or pretest-1 and pretest-2 for the free tests
                        //   seconds: { [questionId]: time on screen }. Missing in attempts from before version 6
    mockInProgress: null, // { mockId, startedAt, answers, flagged, seconds? }
    notes: {},          // { [taskId]: text }
    studyDays: [],      // ['YYYY-MM-DD'], for the streak
    readChanges: [],    // [changeId]
    outsideExamPassedAt: null,
    officialTests: {},  // { questionSet?: { day, correct }, pretest?: { day, percent }, practiceExam?: { day, passed, score? } }, see official.js
    noSubscription: false, // true: the plan has the free tests of this site, and not the two paid ones of AWS
  };
}

const OLD_START = '2027-01-01';

/** MIGRATIONS[n] turns version n into version n + 1. */
const MIGRATIONS = {
  // 2 counts lapses for each review. Its other new fields start with their defaults.
  1: (old) => ({
    ...old,
    reviews: isObject(old.reviews)
      ? Object.fromEntries(Object.entries(old.reviews).map(([id, record]) => [id, isObject(record) ? { lapses: 0, ...record } : record]))
      : old.reviews,
  }),
  // 3 adds `plan`, which starts with its default.
  2: (old) => old,
  // 4 ends the old default start of 1 January 2027. A plan saved with it before that day starts on the
  // day of the last change instead, and a calculated target moves by the same number of days.
  3: (old) => {
    const day = isTime(old.updatedAt) ? dayString(new Date(old.updatedAt)) : dayString();
    if (old.plan?.startDate !== OLD_START || day >= OLD_START) return old;
    const { examDate } = old.settings ?? {};
    return {
      ...old, plan: { ...old.plan, startDate: day },
      settings: old.plan.autoTarget && isDay(examDate) ? { ...old.settings, examDate: addDays(examDate, daysBetween(OLD_START, day)) } : old.settings,
    };
  },
  // 5 plans 40% of the time for reviews, not 20%. A calculated target moves to match: the same work now
  // needs 0.8 / 0.6 of the days, without the spare week. A date that the learner chose never moves: there
  // the calculated hours grow instead. Hours that the learner typed stay.
  4: (old) => {
    const { examDate, weeklyHours } = old.settings ?? {};
    const startDate = old.plan?.startDate;
    if (old.plan?.autoTarget === false && old.plan.entered?.keepHours === false && weeklyHours > 0) {
      return { ...old, settings: { ...old.settings, weeklyHours: Math.min(Math.ceil((weeklyHours * 8) / 3) / 2, 80) } };
    }
    if (!old.plan?.autoTarget || !isDay(startDate) || !isDay(examDate)) return old;
    const days = Math.ceil(((daysBetween(startDate, examDate) - 7) * 4) / 3) + 7;
    return days > 7 ? { ...old, settings: { ...old.settings, examDate: addDays(startDate, days) } } : old;
  },
  // 6 adds the mini-mock: `minis` and `miniInProgress`, which start with their defaults. It also adds `times`
  // to new attempts. Older ones, also a running one, stay without it: their time was not measured.
  5: (old) => old,
  // 7 adds `officialTests`, and two steps to the plan: 195 minutes of work, with 40% of the time for reviews.
  // As in step 4, a calculated target moves, and with a chosen date the calculated hours grow.
  6: (old) => ({ ...old, settings: moreWork(old, 195) }),
  // 8 saves the same things as the CLF-C02 study site. Mini-mocks are in `mocks`, the time for a question is in
  // seconds, and an official result has a day. The plan also gets comparisons and domain tests: 345 minutes.
  7: (old) => {
    const { minis = [], miniInProgress = null, ...rest } = old;
    const running = old.mockInProgress ?? miniInProgress;
    return {
      ...rest, ...officialFrom7(old.officialTests), settings: moreWork(old, 345),
      mocks: Array.isArray(old.mocks) && Array.isArray(minis) ? [...old.mocks, ...minis].map(inSeconds) : old.mocks,
      mockInProgress: running && inSeconds(running),
    };
  },
  // 9 adds `newCards`, which starts with its default.
  8: (old) => old,
};

/** The study goal after the plan got this many minutes of new work. A date that the learner chose never moves. */
function moreWork({ plan, settings, updatedAt }, minutes) {
  const { examDate, weeklyHours } = settings ?? {};
  if (!plan || !isDay(plan.startDate) || !isDay(examDate) || !(weeklyHours > 0)) return settings;
  const hours = minutes / 60 / 0.6;
  if (plan.autoTarget) return { ...settings, examDate: addDays(examDate, Math.ceil((hours / weeklyHours) * 7)) };
  const today = isTime(updatedAt) ? dayString(new Date(updatedAt)) : dayString();
  const days = daysBetween(plan.startDate > today ? plan.startDate : today, examDate);
  if (plan.entered?.keepHours !== false || days < 7) return settings;
  return { ...settings, weeklyHours: Math.min(Math.ceil((weeklyHours + (hours * 7) / days) * 2) / 2, 80) };
}

/** An attempt with `seconds`, as in version 8. Without `times` the time was not measured, and it stays so. */
function inSeconds(attempt) {
  if (!isObject(attempt)) return attempt;
  const { times, seenBefore, ...kept } = attempt;
  return isTimes(times) ? { ...kept, seconds: Object.fromEntries(Object.entries(times).map(([id, ms]) => [id, Math.round(ms / 100) / 10])) } : kept;
}

/** The results of the official AWS tests as version 8 saves them. A test that this site does not know stays out. */
function officialFrom7(saved) {
  const results = isObject(saved?.results) ? saved.results : {};
  const from = (id, pick) => {
    const result = results[id];
    return isObject(result) && isTime(result.at) ? { [id]: { day: dayString(new Date(result.at)), ...pick(result) } } : {};
  };
  return {
    officialTests: {
      ...from('questionSet', ({ correct }) => ({ correct })), ...from('pretest', ({ percent }) => ({ percent })),
      ...from('practiceExam', ({ passed, score }) => ({ passed, ...(Number.isFinite(score) ? { score } : {}) })),
    },
    noSubscription: Boolean(saved?.noSubscriptionAt),
  };
}

export class ProgressError extends Error {}

function isObject(value) { return typeof value === 'object' && value !== null && !Array.isArray(value); }
const isTime = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isTimeOrNull = (value) => value === null || value === undefined || isTime(value);

/** The optional `plan.entered`, see goalOf() in review.js. */
const isEntered = (entered) => entered === undefined || (isObject(entered) && entered.hours > 0
  && (entered.date === null || isDay(entered.date)) && typeof entered.keepHours === 'boolean');

const optional = (isValid) => (value) => value === undefined || isValid(value);
const listOfTexts = (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
/** A result of scoreQuestions() in scoring.js, and one of its domains. */
const isScore = (score) => isObject(score) && [score.correct, score.total, score.percent].every(Number.isFinite);
const isByDomain = (byDomain) => isObject(byDomain) && Object.values(byDomain).every(isScore);
const isTimes = (times) => isObject(times) && Object.values(times).every((time) => Number.isFinite(time) && time >= 0);
/** Fields that an attempt can lack. When they are there, the report and Progress pages use them. */
const MOCK_FIELDS = {
  startedAt: isTime, minutes: Number.isFinite, ids: listOfTexts, flagged: listOfTexts, reasons: isObject, byDomain: isByDomain,
  answers: (answers) => isObject(answers) && Object.values(answers).every(listOfTexts),
  seconds: isTimes,
};

const isMock = (entry) => isScore(entry) && typeof entry.mockId === 'string' && isTime(entry.submittedAt)
  && Object.entries(MOCK_FIELDS).every(([key, isValid]) => optional(isValid)(entry[key]));

/** What each entry must look like. Without this, one bad entry in an import could break every page. */
const ENTRY_RULES = {
  lessons: (entry) => isObject(entry) && isTimeOrNull(entry.completedAt),
  attempts: (entry) => isObject(entry) && typeof entry.itemId === 'string' && typeof entry.objectiveId === 'string'
    && typeof entry.correct === 'boolean' && isTime(entry.at),
  reviews: (entry) => isObject(entry) && Number.isInteger(entry.step) && entry.step >= 0 && entry.step < GAPS.length
    && isDay(entry.due) && isDay(entry.last),
  mistakes: (entry) => isObject(entry) && typeof entry.objectiveId === 'string' && isTime(entry.addedAt) && isTimeOrNull(entry.resolvedAt)
    && optional(listOfTexts)(entry.selected),
  mocks: isMock,
  sessions: isObject,
  notes: (entry) => typeof entry === 'string',
  studyDays: isDay,
  readChanges: (entry) => typeof entry === 'string',
};

/** An unfinished mock exam or mini-mock, see runningAttempt() in mock.js. */
const isMockInProgress = (attempt) => isObject(attempt) && typeof attempt.mockId === 'string' && isTime(attempt.startedAt)
  && Number.isFinite(attempt.minutes) && attempt.minutes > 0 && listOfTexts(attempt.ids) && listOfTexts(attempt.flagged)
  && isObject(attempt.answers) && Object.values(attempt.answers).every(listOfTexts);

/** An unfinished question set, see newSession() in quiz.js. */
const isQuestionSet = (set) => listOfTexts(set.ids) && Number.isInteger(set.index) && set.index >= 0 && set.index < set.ids.length
  && listOfTexts(set.checked) && isObject(set.answers) && Object.values(set.answers).every((answer) => isObject(answer) && listOfTexts(answer.selected));

const inRange = (value, low, high) => typeof value === 'number' && value >= low && value <= high;
const OFFICIAL_RULES = {
  questionSet: ({ correct }) => Number.isInteger(correct) && inRange(correct, 0, 20),
  pretest: ({ percent }) => inRange(percent, 0, 100),
  practiceExam: ({ passed, score }) => typeof passed === 'boolean' && (score === undefined || inRange(score, 100, 1000)),
};
/** A damaged session is dropped and not refused: it is only a bookmark, and the rest of the progress matters more. */
const SESSION_RULES = {
  quiz: isQuestionSet,
  diagnostic: isQuestionSet,
  domain1: isQuestionSet, domain2: isQuestionSet, domain3: isQuestionSet, domain4: isQuestionSet, domain5: isQuestionSet,
  labs: (labs) => Object.values(labs).every(listOfTexts),
  memory: ({ missed }) => listOfTexts(missed),
  final48: ({ done }) => listOfTexts(done),
};

/**
 * Checks and upgrades saved or imported data. Fields that are missing get their
 * default. Fields this version does not know are kept.
 */
export function normalize(data, migrations = MIGRATIONS, version = VERSION) {
  if (!isObject(data) || !Number.isInteger(data.version) || data.version < 1) {
    throw new ProgressError('This is not a progress file from this site.');
  }
  if (data.version > version) {
    throw new ProgressError('This progress comes from a newer version of the site. Reload the page, then try again.');
  }
  let current = structuredClone(data);
  while (current.version < version) {
    const from = current.version;
    current = { ...migrations[from](current), version: from + 1 };
  }
  const defaults = emptyProgress();
  for (const [key, value] of Object.entries(defaults)) {
    if (current[key] === undefined) current[key] = value;
    const sameShape = Array.isArray(value) ? Array.isArray(current[key]) : !isObject(value) || isObject(current[key]);
    if (!sameShape) throw new ProgressError(`The progress file is damaged: "${key}" has the wrong form.`);
  }
  for (const [key, isValid] of Object.entries(ENTRY_RULES)) {
    if (!Object.values(current[key]).every(isValid)) throw new ProgressError(`The progress file is damaged: an entry in "${key}" has the wrong form.`);
  }
  for (const [key, isValid] of Object.entries(SESSION_RULES)) {
    if (current.sessions[key] && !isValid(current.sessions[key])) delete current.sessions[key];
  }
  if (current.mockInProgress !== null && !isMockInProgress(current.mockInProgress)) current.mockInProgress = null;
  if (current.mockInProgress?.seconds !== undefined && !isTimes(current.mockInProgress.seconds)) delete current.mockInProgress.seconds; // the exam matters more
  for (const [key, isValid] of Object.entries(OFFICIAL_RULES)) {
    const result = current.officialTests[key];
    if (result !== undefined && !(isObject(result) && isDay(result.day) && isValid(result))) throw new ProgressError('The progress file is damaged: an entry in "officialTests" has the wrong form.');
  }
  current.noSubscription = current.noSubscription === true;
  current.settings = { ...defaults.settings, ...current.settings };
  const { examDate, weeklyHours } = current.settings;
  if ((examDate !== null && !isDay(examDate)) || (weeklyHours !== null && !(weeklyHours > 0))
    || !isTimeOrNull(current.lastExportAt) || !isTimeOrNull(current.outsideExamPassedAt)
    || (current.diagnostic !== null && !(isScore(current.diagnostic) && isTime(current.diagnostic.completedAt) && isByDomain(current.diagnostic.byDomain)))
    || (current.plan !== null && !(isDay(current.plan?.startDate) && typeof current.plan.autoTarget === 'boolean' && isEntered(current.plan.entered)))
    || (current.daily !== null && !(isDay(current.daily?.day) && listOfTexts(current.daily?.done)))
    || (current.newCards !== null && !(isDay(current.newCards?.day) && listOfTexts(current.newCards?.ids)))) {
    throw new ProgressError('The progress file is damaged: a setting has the wrong form.');
  }
  return current;
}

/** False for a backup from before the mark existed, and for one from another study site. */
export const isMarkedBackup = (text) => JSON.parse(text).exam === EXAM;

const OTHER_EXAM = 'This backup is from another study site, not from this one.';

/** Tasks in Domain 1 to 5 when backups got the `exam` mark. A backup without the mark has no other ones. */
const UNMARKED_TASKS = [3, 3, 4, 2, 2];
const isKnown = (id) => ID_PATTERNS.objective.test(id) && Number(id.split('.')[1]) <= UNMARKED_TASKS[id[0] - 1];

/** Refuses an unmarked backup of another exam. It would replace all progress with objectives that mean something else. */
function refuseOtherExam(progress) {
  const ids = [...Object.keys(progress.lessons), ...[...progress.attempts, ...Object.values(progress.mistakes)].map((entry) => entry.objectiveId)];
  const unknown = ids.find((id) => !isKnown(id));
  if (unknown) throw new ProgressError(`${OTHER_EXAM} This exam has no objective "${unknown}".`);
}

const BLOCKED = 'This browser blocks saving, so your progress will be lost when you close the page.';
const NOT_SAVED = 'Your last change was not saved, because the browser storage is full or blocked. Export your progress in Settings now.';

export function createStore(storage, now = () => new Date()) {
  const listeners = new Set();
  let canSave = Boolean(storage);
  let problem = storage ? null : BLOCKED;
  let progress = emptyProgress();
  let lastText = null; // what this tab last read or wrote
  let unreadable = false; // the saved progress is damaged
  let locked = false; // the damaged progress has no copy yet, so only an import or a reset may replace it

  /** Reads the saved progress when it changed, for example in another tab. Returns true when it did. */
  function read() {
    if (!canSave || locked) return false;
    let saved;
    try {
      saved = storage.getItem(STORAGE_KEY);
    } catch {
      canSave = false;
      problem = BLOCKED;
      return false;
    }
    if (!saved || saved === lastText) return false;
    let data;
    try {
      data = JSON.parse(saved);
      progress = normalize(data);
      lastText = saved;
      return true;
    } catch (error) {
      // Keep the unreadable data, so it can be rescued, and never write over it.
      if (error instanceof ProgressError && data?.version > VERSION) {
        canSave = false;
        problem = `${error.message} Nothing you do now is saved.`;
        return false;
      }
      unreadable = true;
      try {
        storage.setItem(DAMAGED_KEY, saved);
        lastText = saved;
        problem = 'Your saved progress could not be read. A copy was kept in this browser. In Settings you can download that copy and import your last backup.';
      } catch {
        locked = true; // no room for the copy, so leave the original alone
        problem = 'Your saved progress could not be read, and nothing you do now is saved. Import your last backup in Settings.';
      }
      return false;
    }
  }
  read();

  const tell = () => { for (const listener of listeners) listener(progress); };

  function commit(next) {
    progress = next;
    let saved = false;
    if (canSave && !locked) {
      try {
        const text = JSON.stringify(progress);
        storage.setItem(STORAGE_KEY, text);
        lastText = text;
        saved = true;
        if (problem === NOT_SAVED) problem = null;
      } catch (error) {
        console.error('Progress was not saved.', error);
        problem = NOT_SAVED;
      }
    }
    tell();
    return saved;
  }

  /** An import or a reset is the learner's own choice, so it also replaces damaged progress. */
  function replaceAll(next) {
    locked = false;
    const saved = commit(next);
    if (saved && unreadable) { unreadable = false; problem = null; tell(); }
    return saved;
  }

  return {
    /** A sentence for the user when saving does not work, else null. */
    get problem() { return problem; },

    /** The current progress. Read only: use update() to change it. */
    get: () => progress,

    /** update((p) => { p.notes['1.1'] = 'text'; }). Returns false when it was not saved. */
    update(change) {
      read(); // another tab may have saved since, and its work must not be lost
      const next = structuredClone(progress);
      change(next);
      next.updatedAt = now().toISOString();
      return commit(next);
    },

    /** Runs after every change. Returns a function that stops it. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** The backup file as text. Also records the time, for the 7-day reminder. */
    exportText() {
      this.update((next) => { next.lastExportAt = now().toISOString(); });
      return JSON.stringify({ exam: EXAM, ...progress }, null, 2);
    },

    /** Checks a backup file and returns its progress, without changing anything. Throws ProgressError. */
    readBackup(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw new ProgressError('This file is not valid JSON.'); }
      if (isObject(data) && data.exam !== undefined && data.exam !== EXAM) throw new ProgressError(OTHER_EXAM);
      const backup = normalize(data);
      if (backup.exam === undefined) refuseOtherExam(backup);
      delete backup.exam;
      return backup;
    },

    /** Replaces all progress. Throws ProgressError and changes nothing when the file is not valid. */
    importText(text) {
      return replaceAll(this.readBackup(text));
    },

    /** Adds the progress of a backup file to the progress of this device. Throws like importText(). */
    mergeText(text) {
      const backup = this.readBackup(text);
      read(); // another tab may have saved since
      return replaceAll({ ...mergeProgress(progress, backup), updatedAt: now().toISOString() });
    },

    /** Deletes everything, also the copy of progress that could not be read. */
    reset() {
      try { storage?.removeItem(DAMAGED_KEY); } catch { /* the browser blocks its storage, so there is no copy */ }
      return replaceAll(emptyProgress());
    },

    /** The text of progress that could not be read, or null. */
    damagedText() {
      try { return storage?.getItem(DAMAGED_KEY) ?? (locked ? storage.getItem(STORAGE_KEY) : null); } catch { return null; }
    },

    /** Takes over changes from another tab. */
    refresh() { if (read()) tell(); },
  };
}

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export const store = createStore(browserStorage());
globalThis.addEventListener?.('storage', (event) => { if (event.key === STORAGE_KEY) store.refresh(); });
