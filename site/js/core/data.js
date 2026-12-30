// Loads content from site/data. One file at a time, only when a page needs it.
//
// Every failure becomes a DataError with a plain `userMessage`. Let it reach the
// router: the page then shows the message and a "Try again" button.

const DATA_URL = new URL('../../data/', import.meta.url);
const cache = new Map();

export class DataError extends Error {
  /** @param {'missing'|'network'|'broken'} kind */
  constructor(kind, path, cause) {
    super(`data/${path}: ${kind}${cause ? ` (${cause.message ?? cause})` : ''}`);
    this.name = 'DataError';
    this.kind = kind;
    this.path = path;
    this.userMessage = {
      missing: `The content file data/${path} is missing from the site.`,
      network: `The content file data/${path} did not download. Check your connection, then try again.`,
      broken: `The content file data/${path} is damaged, so it cannot be shown. Your saved progress is safe.`,
    }[kind];
  }
}

async function fetchJson(path, isValid) {
  let response;
  try {
    // 'no-cache' asks the server if the file changed, so content is never old while online.
    response = await fetch(new URL(path, DATA_URL), { cache: 'no-cache' });
  } catch (error) {
    throw new DataError('network', path, error);
  }
  if (response.status === 404) throw new DataError('missing', path);
  if (!response.ok) throw new DataError('network', path, `status ${response.status}`);

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new DataError('broken', path, error);
  }
  if (!isValid(data)) throw new DataError('broken', path, 'unexpected structure');
  return data;
}

function load(path, isValid) {
  if (!cache.has(path)) {
    const promise = fetchJson(path, isValid);
    promise.catch(() => cache.delete(path)); // a failed load can be tried again
    cache.set(path, promise);
  }
  return cache.get(path);
}

const hasList = (key) => (data) => Array.isArray(data?.[key]);

// --- Syllabus ---
export const loadSyllabus = () => load('syllabus.json', hasList('domains'));

/** Flat lists of a loaded syllabus: { tasks, objectives, objective(id), task(id) }. */
export function indexSyllabus(syllabus) {
  const tasks = syllabus.domains.flatMap((domain) =>
    domain.tasks.map((task) => ({ ...task, domainId: domain.id })));
  const objectives = tasks.flatMap((task) =>
    task.objectives.map((objective) => ({ ...objective, taskId: task.id, domainId: task.domainId })));
  return {
    tasks,
    objectives,
    task: (id) => tasks.find((task) => task.id === id) ?? null,
    objective: (id) => objectives.find((objective) => objective.id === id) ?? null,
  };
}

// --- Content, one task at a time. Each returns { complete, items, ... } ---
export const loadLessons = (taskId) => load(`lessons/${taskId}.json`, hasList('items'));
export const loadFlashcards = (taskId) => load(`flashcards/${taskId}.json`, hasList('items'));
export const loadQuestions = (taskId) => load(`questions/${taskId}.json`, hasList('items'));

// --- Exams ---
export const MOCK_NUMBERS = [1, 2, 3, 4, 5, 6];
export const loadMock = (number) => load(`mocks/mock-${number}.json`, hasList('items'));
/** The free pretests of this site. They have the format of a mock, but never count towards readiness. */
export const PRETEST_NUMBERS = [1, 2];
export const loadPretest = (number) => load(`pretests/pretest-${number}.json`, hasList('items'));
export const EXAM_IDS = [...MOCK_NUMBERS.map((n) => `mock-${n}`), ...PRETEST_NUMBERS.map((n) => `pretest-${n}`)];
/** 'mock-1' or 'pretest-1' */
export const loadExam = (id) => (id.startsWith('pretest-') ? loadPretest(id.slice(8)) : loadMock(id.slice(5)));
export const loadDiagnostic = () => load('diagnostic.json', hasList('items'));

// --- Reference ---
export const loadServices = () => load('services.json', hasList('items'));
export const loadComparisons = () => load('comparisons.json', hasList('items'));
export const loadGlossary = () => load('glossary.json', hasList('items'));
export const loadCheatsheets = () => load('cheatsheets.json', hasList('items'));
export const loadMnemonics = () => load('mnemonics.json', hasList('items'));
export const loadLabs = () => load('labs.json', hasList('items'));
export const loadBeyond = () => load('beyond.json', hasList('items'));

// --- Exam monitor ---
export const loadChangelog = () => load('changelog.json', hasList('entries'));
export const loadReviewFlags = () => load('review-flags.json', hasList('flags'));
export const loadMonitorStatus = () => load('monitor-status.json', hasList('sources'));

/** Content that is still in use. Retired items stay in the files so old progress keeps its meaning. */
export const active = (items) => items.filter((item) => !item.retired);

/** Forget downloaded files. For tests, and for a "reload content" button. */
export const clearDataCache = () => cache.clear();
