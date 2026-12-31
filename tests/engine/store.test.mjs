import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressError, STORAGE_KEY, VERSION, createStore, emptyProgress, normalize } from '../../site/js/core/store.js';
import { addDays, dayString, daysBetween } from '../../site/js/core/dates.js';
import { goalOf } from '../../site/js/core/review.js';
import { scoreQuestions } from '../../site/js/core/scoring.js';
import { newAttempt, submitAttempt } from '../../site/js/pages/mock.js';
import { memoryStorage, question } from '../helpers.mjs';

// Written by version 1 of the site. Never change it.
const VERSION_1 = {
  version: 1, updatedAt: '2026-12-20T10:00:00.000Z', lastExportAt: null,
  settings: { examDate: '2027-02-01', weeklyHours: 6, theme: 'dark' },
  lessons: { '1.1.1': { completedAt: '2026-12-19T10:00:00.000Z' } },
  attempts: [{ itemId: 'Q-1.1.1-01', objectiveId: '1.1.1', source: 'practice', correct: false, confidence: 'sure', at: '2026-12-20T10:00:00.000Z' }],
  reviews: { 'Q-1.1.1-01': { step: 0, due: '2026-12-21', last: '2026-12-20' } },
  mistakes: { 'Q-1.1.1-01': { objectiveId: '1.1.1', addedAt: '2026-12-20T10:00:00.000Z', resolvedAt: null } },
  mocks: [], mockInProgress: null, notes: { 1.1: 'my note' }, studyDays: ['2026-12-19', '2026-12-20'], readChanges: [], outsideExamPassedAt: null,
};

test('version 1 progress is upgraded and nothing is lost', () => {
  const store = createStore(memoryStorage({ [STORAGE_KEY]: JSON.stringify(VERSION_1) }));
  assert.equal(store.problem, null);
  const { version, reviews, diagnostic, sessions, daily, newCards, plan, officialTests, noSubscription, ...rest } = store.get();
  assert.equal(version, VERSION);
  assert.deepEqual(reviews, { 'Q-1.1.1-01': { step: 0, due: '2026-12-21', last: '2026-12-20', lapses: 0 } });
  assert.deepEqual([diagnostic, sessions, daily, newCards, plan, officialTests, noSubscription], [null, {}, null, null, null, {}, false]);
  const { version: _, reviews: __, ...before } = VERSION_1;
  assert.deepEqual(rest, before);
});

test('version 2 progress keeps its exam date and hours', () => {
  const old = { ...VERSION_1, version: 2, diagnostic: null, sessions: {}, daily: null };
  const store = createStore(memoryStorage({ [STORAGE_KEY]: JSON.stringify(old) }));
  assert.equal(store.problem, null);
  assert.deepEqual(goalOf(store.get(), '2026-12-26'), {
    startDate: '2026-12-19', weeklyHours: 6, examDate: '2027-02-01', autoTarget: false, entered: { hours: 6, date: '2027-02-01', keepHours: true },
  });
});

test('version 3: a plan with the old default start moves to the day of the last change', () => {
  // Version 5, then 8 days for the new steps of version 7 and 14 for those of version 8.
  const longer = (start, end) => addDays(start, Math.ceil(((daysBetween(start, end) - 7) * 4) / 3) + 7 + 8 + 14);
  const upgrade = (plan, examDate, updatedAt = '2026-12-26T04:00:00.000Z') => {
    const { settings, plan: after } = normalize({ ...VERSION_1, version: 3, updatedAt, plan, settings: { examDate, weeklyHours: 5, theme: 'dark' } });
    return [after.startDate, settings.examDate, settings.weeklyHours];
  };
  const day = dayString(new Date('2026-12-26T04:00:00.000Z')); // local time
  const shift = daysBetween('2027-01-01', day);
  assert.deepEqual(upgrade({ startDate: '2027-01-01', autoTarget: true }, '2027-04-26'), [day, longer(day, addDays('2027-04-26', shift)), 5]);
  assert.deepEqual(upgrade({ startDate: '2027-01-01', autoTarget: false }, '2027-04-26'), [day, '2027-04-26', 5], 'a chosen exam date never moves');
  assert.deepEqual(upgrade({ startDate: '2027-01-15', autoTarget: true }, '2027-05-10'), ['2027-01-15', longer('2027-01-15', '2027-05-10'), 5], 'another start stays');
  assert.deepEqual(upgrade({ startDate: '2027-01-01', autoTarget: true }, '2027-07-07', '2027-01-20T10:00:00.000Z'), ['2027-01-01', longer('2027-01-01', '2027-07-07'), 5], 'a plan that has started stays');
});

test('version 4: with a chosen date, calculated hours grow and typed hours stay', () => {
  const upgrade = (weeklyHours, keepHours) => {
    const plan = { startDate: '2026-12-26', autoTarget: false, entered: { hours: 3, date: '2027-04-01', keepHours } };
    const after = normalize({ ...VERSION_1, version: 4, plan, settings: { examDate: '2027-04-01', weeklyHours, theme: 'dark' } });
    assert.equal(after.settings.examDate, '2027-04-01');
    assert.deepEqual(after.plan, plan);
    return after.settings.weeklyHours;
  };
  assert.deepEqual([upgrade(6, false), upgrade(5, false), upgrade(0.5, false), upgrade(75, false), upgrade(6, true)], [9.5, 8.5, 2.5, 80, 6]);
});

test('version 4: a calculated target gets more time for reviews, a chosen date stays', () => {
  const upgrade = (autoTarget) => normalize({ ...VERSION_1, version: 4, plan: { startDate: '2026-12-26', autoTarget }, settings: { examDate: addDays('2026-12-26', 187), weeklyHours: 3, theme: 'dark' } }).settings.examDate;
  assert.equal(daysBetween('2026-12-26', upgrade(true)), 283, 'a new plan has 282 days: each step rounds up');
  assert.equal(daysBetween('2026-12-26', upgrade(false)), 187);
});

test('version 6: the new steps move a calculated target, and never a chosen date', () => {
  const upgrade = (plan, weeklyHours = 3) => normalize({ ...VERSION_1, version: 6, plan, settings: { examDate: '2027-08-30', weeklyHours, theme: 'dark' } });
  assert.equal(upgrade({ startDate: '2026-12-26', autoTarget: true }).settings.examDate, '2027-10-05');
  const chosen = (keepHours) => upgrade({ startDate: '2026-12-26', autoTarget: false, entered: { hours: 3, date: '2027-08-30', keepHours } }).settings;
  assert.deepEqual([chosen(true).examDate, chosen(true).weeklyHours], ['2027-08-30', 3]);
  assert.deepEqual([chosen(false).examDate, chosen(false).weeklyHours], ['2027-08-30', 4]);
  assert.equal(upgrade(null).plan, null);
});

test('version 7: mini-mocks, times and official results keep their meaning', () => {
  const at = '2026-12-28T10:00:00.000Z';
  const score = { correct: 1, total: 2, percent: 50 };
  const mock = { ...score, mockId: 'mock-1', submittedAt: at, times: { 'M1-Q01': 61_250, 'M1-Q02': 0 } };
  const untimed = { ...score, mockId: 'mock-2', submittedAt: at };
  const mini = { ...score, mockId: 'mini', submittedAt: at, times: { 'Q-1.1.1-01': 5000 } };
  const miniInProgress = { mockId: 'mini', startedAt: at, minutes: 28, ids: ['Q-1.1.1-02'], seed: 'x', index: 0, answers: {}, flagged: [], seenBefore: 0, times: { 'Q-1.1.1-02': 1500 } };
  const upgrade = (extra) => normalize({ ...VERSION_1, version: 7, mocks: [mock, untimed], minis: [mini], miniInProgress, ...extra });
  const after = upgrade({ officialTests: { noSubscriptionAt: at, results: { questionSet: { correct: 14, at }, pretest: { percent: 81.5, at }, practiceExam: { passed: true, score: 780, at } } } });
  assert.deepEqual(after.mocks.map(({ mockId, seconds }) => [mockId, seconds]), [['mock-1', { 'M1-Q01': 61.3, 'M1-Q02': 0 }], ['mock-2', undefined], ['mini', { 'Q-1.1.1-01': 5 }]]);
  assert.deepEqual([after.mockInProgress.mockId, after.mockInProgress.seconds], ['mini', { 'Q-1.1.1-02': 1.5 }]);
  const day = dayString(new Date(at));
  assert.deepEqual(after.officialTests, { questionSet: { day, correct: 14 }, pretest: { day, percent: 81.5 }, practiceExam: { day, passed: true, score: 780 } });
  assert.equal(after.noSubscription, true);
  assert.ok(!('minis' in after) && !('miniInProgress' in after) && !('times' in after.mocks[0]));
  assert.equal(upgrade({}).noSubscription, false);
  assert.equal(normalize({ ...emptyProgress(), noSubscription: 'yes' }).noSubscription, false);
});

test('version 8: the daily limit for new cards starts empty, and everything else stays', () => {
  const { newCards: _, ...before } = {
    ...emptyProgress(), version: 8, updatedAt: '2026-12-30T10:00:00.000Z',
    plan: { startDate: '2026-12-30', autoTarget: true, entered: { hours: 3, date: null, keepHours: false } },
    settings: { examDate: '2027-10-08', weeklyHours: 3, theme: 'dark' },
    reviews: { 'F-1.1.1-01': { step: 1, due: '2027-01-02', last: '2026-12-30', lapses: 0 } },
    daily: { day: '2026-12-30', done: ['cards'] }, notes: { '1.1': 'my note' },
  };
  assert.deepEqual(normalize(structuredClone(before)), { ...before, version: VERSION, newCards: null });
});

test('a version 1 backup can be imported', () => {
  const store = createStore(memoryStorage());
  assert.equal(store.importText(JSON.stringify(VERSION_1)), true);
  assert.equal(store.get().notes['1.1'], 'my note');
});

const SCORE = { correct: 1, total: 2, percent: 50 };
const MOCK = { ...SCORE, mockId: 'mock-1', submittedAt: '2026-12-20T10:00:00.000Z' };
const bad = {
  'an attempt without a date': (p) => { p.attempts = [{ itemId: 'x', objectiveId: '1.1.1', correct: true }]; },
  'an attempt that is null': (p) => { p.attempts = [null]; },
  'a review with a wrong step': (p) => { p.reviews.x = { step: 9, due: '2026-12-21', last: '2026-12-20' }; },
  'a review with a wrong date': (p) => { p.reviews.x = { step: 0, due: 'soon', last: '2026-12-20' }; },
  'a mistake without an objective': (p) => { p.mistakes.x = { addedAt: '2026-12-20T10:00:00.000Z' }; },
  'a note that is a number': (p) => { p.notes.x = 5; },
  'a wrong exam date': (p) => { p.settings.examDate = '2027-02-31'; },
  'a wrong start date': (p) => { p.plan = { startDate: 'soon', autoTarget: true }; },
  'a plan with wrong entered values': (p) => { p.plan = { startDate: '2027-01-01', autoTarget: true, entered: { hours: 3, date: 'soon', keepHours: false } }; },
  'a plan without a target choice': (p) => { p.plan = { startDate: '2027-01-01' }; },
  'wrong weekly hours': (p) => { p.settings.weeklyHours = 'many'; },
  'a wrong study day': (p) => { p.studyDays = [7]; },
  'a mock without a date': (p) => { p.mocks = [{ ...SCORE, mockId: 'mock-1' }]; },
  'a mock without a score': (p) => { p.mocks = [{ mockId: 'mock-1', submittedAt: '2026-12-20T10:00:00.000Z' }]; },
  'a mock with a damaged domain': (p) => { p.mocks = [{ ...MOCK, byDomain: { 1: null } }]; },
  'a mock with damaged answers': (p) => { p.mocks = [{ ...MOCK, answers: { 'M1-Q01': 7 } }]; },
  'a mock with a damaged question list': (p) => { p.mocks = [{ ...MOCK, ids: 'x' }]; },
  'a mistake with a damaged answer': (p) => { p.mistakes.x = { objectiveId: '1.1.1', addedAt: '2026-12-20T10:00:00.000Z', selected: {} }; },
  'a diagnostic without a score': (p) => { p.diagnostic = { completedAt: '2026-12-20T10:00:00.000Z', byDomain: {} }; },
  'a diagnostic with a damaged domain': (p) => { p.diagnostic = { ...SCORE, completedAt: '2026-12-20T10:00:00.000Z', byDomain: { 1: {} } }; },
  'a wrong official result': (p) => { p.officialTests.questionSet = { day: '2026-12-20', correct: 21 }; },
  'an official result without a day': (p) => { p.officialTests.pretest = { percent: 80 }; },
  'official results that are a list': (p) => { p.officialTests = []; },
  'a wrong outside exam date': (p) => { p.outsideExamPassedAt = 'not-a-date'; },
  'a daily record with a wrong day': (p) => { p.daily = { day: 'soon', done: [] }; },
  'new cards with a wrong day': (p) => { p.newCards = { day: 'soon', ids: [] }; },
  'new cards that are not texts': (p) => { p.newCards = { day: '2026-12-20', ids: [42] }; },
  'a daily record with non-text steps': (p) => { p.daily = { day: '2026-12-20', done: [42] }; },
};
for (const [name, change] of Object.entries(bad)) {
  test(`import refuses ${name} and changes nothing`, () => {
    const store = createStore(memoryStorage());
    store.update((p) => { p.notes['1.1'] = 'keep me'; });
    const file = emptyProgress();
    change(file);
    assert.throws(() => store.importText(JSON.stringify(file)), ProgressError);
    assert.equal(store.get().notes['1.1'], 'keep me');
  });
}

test('reading a backup does not change anything', () => {
  const store = createStore(memoryStorage());
  assert.equal(store.readBackup(JSON.stringify(VERSION_1)).notes['1.1'], 'my note');
  assert.deepEqual(store.get(), emptyProgress());
});

test('two tabs do not overwrite each other', () => {
  const storage = memoryStorage();
  const [one, two] = [createStore(storage), createStore(storage)];
  one.update((p) => { p.notes['1.1'] = 'one'; });
  two.update((p) => { p.notes['1.2'] = 'two'; });
  assert.deepEqual(createStore(storage).get().notes, { 1.1: 'one', 1.2: 'two' });
  let calls = 0;
  one.subscribe(() => { calls += 1; });
  one.refresh();
  one.refresh();
  assert.equal(calls, 1);
  assert.equal(one.get().notes['1.2'], 'two');
});

test('an old tab does not write over progress from a newer version', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  const newer = JSON.stringify({ version: VERSION + 1 });
  storage.setItem(STORAGE_KEY, newer);
  assert.equal(store.update((p) => { p.notes.x = 'y'; }), false);
  assert.equal(storage.getItem(STORAGE_KEY), newer);
  assert.match(store.problem, /newer version/);
});

test('a full storage is reported, and the problem goes away when saving works again', (t) => {
  t.mock.method(console, 'error', () => {});
  const storage = memoryStorage();
  const { setItem } = storage;
  const store = createStore(storage);
  storage.setItem = () => { throw new Error('quota'); };
  assert.equal(store.update(() => {}), false);
  assert.match(store.problem, /not saved/);
  storage.setItem = setItem;
  assert.equal(store.update(() => {}), true);
  assert.equal(store.problem, null);
});

test('normalize keeps empty progress as it is', () => assert.deepEqual(normalize(emptyProgress()), emptyProgress()));

test('damaged progress without room for a copy: nothing writes over it, but an import or a reset may', () => {
  for (const replace of [(store) => store.importText(JSON.stringify(emptyProgress())), (store) => store.reset()]) {
    const storage = memoryStorage({ [STORAGE_KEY]: '{bad' });
    const { setItem } = storage;
    storage.setItem = (key, value) => { if (key.endsWith('.damaged')) throw new Error('quota'); setItem(key, value); };
    const store = createStore(storage);
    assert.equal(store.update((p) => { p.notes['1.1'] = 'new'; }), false);
    assert.equal(storage.getItem(STORAGE_KEY), '{bad');
    assert.equal(store.damagedText(), '{bad');
    assert.equal(replace(store), true, 'the choice of the learner is saved');
    assert.equal(store.problem, null);
    assert.equal(store.update((p) => { p.notes['1.1'] = 'new'; }), true);
    assert.equal(createStore(storage).get().notes['1.1'], 'new');
  }
});

test('damaged progress can be downloaded, and the warning ends after an import', () => {
  const store = createStore(memoryStorage({ [STORAGE_KEY]: '{bad' }));
  assert.equal(store.damagedText(), '{bad');
  assert.match(store.problem, /could not be read/);
  store.importText(JSON.stringify(emptyProgress()));
  assert.equal(store.problem, null);
  assert.equal(store.damagedText(), '{bad', 'the copy stays');
  assert.equal(createStore(memoryStorage()).damagedText(), null);
});

test('a reset also deletes the copy that could not be read', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{bad' });
  const store = createStore(storage);
  assert.equal(store.reset(), true);
  assert.equal(store.damagedText(), null);
  assert.equal(createStore(storage).problem, null);
});

test('a real mock and diagnostic result can be saved and imported', () => {
  const questions = [question('M1-Q01', '1.1.1', 'One?'), question('M1-Q02', '2.1.1', 'Two?')];
  const store = createStore(memoryStorage());
  store.update((p) => {
    p.mockInProgress = { ...newAttempt({ id: 'mock-1', minutes: 90, items: questions }), answers: { 'M1-Q01': ['b'] } };
    submitAttempt(p, p.mockInProgress.startedAt, questions);
    const { results, ...score } = scoreQuestions(questions, {});
    p.diagnostic = { completedAt: '2026-12-20T10:00:00.000Z', ...score };
  });
  const text = store.exportText();
  assert.equal(createStore(memoryStorage()).importText(text), true);
  assert.equal(JSON.parse(text).mocks[0].total, 2);
});

test('a damaged unfinished session is dropped, and everything else is kept', () => {
  const good = { ids: ['Q-1.1.1-01'], index: 0, seed: 'x', checked: [], answers: { 'Q-1.1.1-01': { selected: ['a'], confidence: null } } };
  const keep = (sessions) => normalize({ ...emptyProgress(), notes: { 1.1: 'mine' }, sessions });
  assert.deepEqual(keep({ quiz: good, labs: { 'LAB-01': ['x'] } }).sessions, { quiz: good, labs: { 'LAB-01': ['x'] } });
  const bad = keep({ quiz: { ...good, index: 1 }, diagnostic: { ids: ['DG-01'] }, labs: { 'LAB-01': 3 }, memory: {}, final48: { done: 'x' } });
  assert.deepEqual(bad.sessions, {});
  assert.equal(bad.notes['1.1'], 'mine');
});

test('a damaged mockInProgress is dropped, and a valid one is kept', () => {
  const valid = newAttempt({ id: 'mock-1', minutes: 90, items: [question('M1-Q01', '1.1.1', 'One?')] });
  assert.deepEqual(normalize({ ...emptyProgress(), mockInProgress: valid }).mockInProgress, valid);
  for (const damaged of ['bad', { mockId: 'mock-1' }, { ...valid, minutes: 0 }, { ...valid, answers: { 'M1-Q01': 'a' } }]) {
    const result = normalize({ ...emptyProgress(), notes: { 1.1: 'mine' }, mockInProgress: damaged });
    assert.equal(result.mockInProgress, null);
    assert.equal(result.notes['1.1'], 'mine');
  }
});
