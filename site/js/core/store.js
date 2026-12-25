// Saved progress, in localStorage. First version. Owner after FOUNDATION: ENGINE.
//
// Change saved progress only through store.update(). To change the format, raise
// VERSION and add one step to MIGRATIONS. Never edit an old step.

export const STORAGE_KEY = 'aifc01.progress';
export const VERSION = 1;

/** Dates ending in `At` are ISO timestamps. `examDate` and `due` are 'YYYY-MM-DD'. */
export function emptyProgress() {
  return {
    version: VERSION,
    updatedAt: null,
    lastExportAt: null,
    settings: { examDate: null, weeklyHours: null, theme: 'system' },
    lessons: {},        // { [objectiveId]: { completedAt } }
    attempts: [],       // [{ itemId, objectiveId, source, correct, confidence, at }]
                        //   source: check | practice | diagnostic | mock | compare | beyond
                        //   confidence: sure | unsure | guess | null
    reviews: {},        // { [itemId]: { step, due, last } }, see review.js
    mistakes: {},       // { [itemId]: { objectiveId, addedAt, resolvedAt } }
    mocks: [],          // [{ mockId, startedAt, submittedAt, correct, total, percent, byDomain, answers }]
    mockInProgress: null, // { mockId, startedAt, answers, flagged }
    notes: {},          // { [taskId]: text }
    studyDays: [],      // ['YYYY-MM-DD'], for the streak
    readChanges: [],    // [changeId]
    outsideExamPassedAt: null,
  };
}

/** MIGRATIONS[n] turns version n into version n + 1. */
const MIGRATIONS = {};

export class ProgressError extends Error {}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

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
  current.settings = { ...defaults.settings, ...current.settings };
  return current;
}

export function createStore(storage, now = () => new Date()) {
  const listeners = new Set();
  let canSave = Boolean(storage);
  let problem = storage ? null : 'This browser blocks saving, so your progress will be lost when you close the page.';
  let progress = emptyProgress();

  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (saved) {
      try {
        progress = normalize(JSON.parse(saved));
      } catch (error) {
        // Keep the unreadable data, so it can be rescued, and never write over it.
        if (error instanceof ProgressError && JSON.parse(saved)?.version > VERSION) {
          canSave = false;
          problem = `${error.message} Nothing you do now is saved.`;
        } else {
          storage.setItem(`${STORAGE_KEY}.damaged`, saved);
          problem = 'Your saved progress could not be read. A copy was kept in this browser. Import your last backup in Settings.';
        }
      }
    }
  } catch {
    canSave = false;
    problem = 'This browser blocks saving, so your progress will be lost when you close the page.';
  }

  function commit(next) {
    progress = next;
    let saved = false;
    if (canSave) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(progress));
        saved = true;
      } catch (error) {
        console.error('Progress was not saved.', error);
      }
    }
    for (const listener of listeners) listener(progress);
    return saved;
  }

  return {
    /** A sentence for the user when saving does not work, else null. */
    get problem() { return problem; },

    /** The current progress. Read only: use update() to change it. */
    get: () => progress,

    /** update((p) => { p.notes['1.1'] = 'text'; }). Returns false when it was not saved. */
    update(change) {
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

    /** Replaces all progress. Throws ProgressError and changes nothing when the file is not valid. */
    importText(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw new ProgressError('This file is not valid JSON.'); }
      return commit(normalize(data));
    },

    reset: () => commit(emptyProgress()),
  };
}

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export const store = createStore(browserStorage());
