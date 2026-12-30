// Saved progress, in localStorage. Owner: ENGINE.
//
// Change saved progress only through store.update(). To change the format, raise
// VERSION and add one step to MIGRATIONS. Never edit an old step.

import { addDays, dayString, daysBetween, isDay } from './dates.js';
import { mergeProgress } from './merge.js';
import { isResult } from './official.js';
import { GAPS } from './review.js';

export const STORAGE_KEY = 'aifc01.progress';
const DAMAGED_KEY = `${STORAGE_KEY}.damaged`;
export const VERSION = 7;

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
                        //   source: check | practice | diagnostic | mock | compare | beyond. A free pretest is a mock here
                        //   confidence: sure | unsure | guess | null
    reviews: {},        // { [itemId]: { step, due, last, lapses } }, see review.js
    mistakes: {},       // { [itemId]: { objectiveId, addedAt, resolvedAt, kind?: wrong | guess, selected? } }
    diagnostic: null,   // { completedAt, correct, total, percent, byDomain }
    sessions: {},       // unfinished question sets, so a refresh loses nothing: { quiz?, diagnostic? }.
                        // Also ticks and clues: { labs?: { [labId]: [text] }, memory?: { missed: [id] }, final48?: { done: [id] } }
    daily: null,        // { day, done: ['recall' | 'cards'] }, the steps of today's session
    mocks: [],          // mocks and free pretests: [{ mockId: 'mock-1' or 'pretest-1', startedAt, submittedAt, correct, total, percent, byDomain, answers, times? }]
    mockInProgress: null, // { mockId, startedAt, answers, flagged, times? }. times: milliseconds for each question, see pace.js
    minis: [],          // finished mini-mocks, with the fields of `mocks` and seenBefore. They never count towards readiness
    miniInProgress: null, // like mockInProgress, see mini.js
    notes: {},          // { [taskId]: text }
    studyDays: [],      // ['YYYY-MM-DD'], for the streak
    readChanges: [],    // [changeId]
    outsideExamPassedAt: null,
    officialTests: { noSubscriptionAt: null, results: {} }, // see official.js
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
  6: (old) => {
    const { examDate, weeklyHours } = old.settings ?? {};
    const startDate = old.plan?.startDate;
    if (!old.plan || !isDay(startDate) || !isDay(examDate) || !(weeklyHours > 0)) return old;
    const hours = 195 / 60 / 0.6;
    if (old.plan.autoTarget) return { ...old, settings: { ...old.settings, examDate: addDays(examDate, Math.ceil((hours / weeklyHours) * 7)) } };
    const today = isTime(old.updatedAt) ? dayString(new Date(old.updatedAt)) : dayString();
    const days = daysBetween(startDate > today ? startDate : today, examDate);
    if (old.plan.entered?.keepHours !== false || days < 7) return old;
    return { ...old, settings: { ...old.settings, weeklyHours: Math.min(Math.ceil((weeklyHours + (hours * 7) / days) * 2) / 2, 80) } };
  },
};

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
const isTimes = (times) => isObject(times) && Object.values(times).every((ms) => Number.isFinite(ms) && ms >= 0);
/** Fields that an attempt can lack. When they are there, the report and Progress pages use them. */
const MOCK_FIELDS = {
  startedAt: isTime, minutes: Number.isFinite, ids: listOfTexts, flagged: listOfTexts, reasons: isObject, byDomain: isByDomain,
  answers: (answers) => isObject(answers) && Object.values(answers).every(listOfTexts),
  times: isTimes,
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
  minis: (entry) => isMock(entry) && isTime(entry.startedAt),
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
/** A damaged session is dropped and not refused: it is only a bookmark, and the rest of the progress matters more. */
const SESSION_RULES = {
  quiz: isQuestionSet,
  diagnostic: isQuestionSet,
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
  for (const key of ['mockInProgress', 'miniInProgress']) {
    if (current[key] !== null && !isMockInProgress(current[key])) current[key] = null;
    if (current[key]?.times !== undefined && !isTimes(current[key].times)) delete current[key].times; // the exam matters more
  }
  current.settings = { ...defaults.settings, ...current.settings };
  current.officialTests = { ...defaults.officialTests, ...current.officialTests };
  const { noSubscriptionAt, results } = current.officialTests;
  if (!isTimeOrNull(noSubscriptionAt) || !isObject(results) || !Object.entries(results).every(([id, result]) => isResult(id, result))) {
    throw new ProgressError('The progress file is damaged: a result of an official AWS test has the wrong form.');
  }
  const { examDate, weeklyHours } = current.settings;
  if ((examDate !== null && !isDay(examDate)) || (weeklyHours !== null && !(weeklyHours > 0))
    || !isTimeOrNull(current.lastExportAt) || !isTimeOrNull(current.outsideExamPassedAt)
    || (current.diagnostic !== null && !(isScore(current.diagnostic) && isTime(current.diagnostic.completedAt) && isByDomain(current.diagnostic.byDomain)))
    || (current.plan !== null && !(isDay(current.plan?.startDate) && typeof current.plan.autoTarget === 'boolean' && isEntered(current.plan.entered)))
    || (current.daily !== null && !(isDay(current.daily?.day) && listOfTexts(current.daily?.done)))) {
    throw new ProgressError('The progress file is damaged: a setting has the wrong form.');
  }
  return current;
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
      return JSON.stringify(progress, null, 2);
    },

    /** Checks a backup file and returns its progress, without changing anything. Throws ProgressError. */
    readBackup(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw new ProgressError('This file is not valid JSON.'); }
      return normalize(data);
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
