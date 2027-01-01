import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeProgress } from '../../site/js/core/merge.js';
import { completeLesson, goalOf, recordAnswer, recordCard } from '../../site/js/core/review.js';
import { createStore, emptyProgress, normalize } from '../../site/js/core/store.js';
import { newAttempt, submitAttempt } from '../../site/js/pages/mock.js';
import { memoryStorage, question } from '../helpers.mjs';

const at = (day, hour = 10) => new Date(`2027-01-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00`);
const Q = ['Q-1.1.1-01', 'Q-1.1.1-02', 'Q-2.1.1-01'].map((id) => question(id, id.slice(2, 7), id));
const answer = (p, q, right, when) => recordAnswer(p, { question: q, selected: [right ? 'a' : 'b'], confidence: 'sure', source: 'practice' }, when);
const progress = (change) => { const p = emptyProgress(); change(p); return p; };
/** What must be the same on both devices after both combined. */
const shared = ({ settings, plan, sessions, mockInProgress, updatedAt, lastExportAt, ...rest }) => rest;

const phone = progress((p) => {
  completeLesson(p, '1.1.1', at(2));
  answer(p, Q[0], false, at(2));
  recordCard(p, 'F-1.1.1-01', 'good', at(3));
  answer(p, Q[1], false, at(4));
  p.notes = { 1.1: 'phone', 1.2: 'same', 2.1: 'short' };
  p.sessions = { labs: { 'LAB-01': ['a'] }, final48: { done: ['x'] } };
  p.daily = { day: '2027-01-04', done: ['recall'] };
});
const laptop = progress((p) => {
  completeLesson(p, '1.1.1', at(1));
  completeLesson(p, '2.1.1', at(3));
  answer(p, Q[0], true, at(5));
  answer(p, Q[1], false, at(1));
  answer(p, Q[1], true, at(5));
  answer(p, Q[2], false, at(3));
  recordCard(p, 'F-1.1.1-01', 'again', at(3));
  p.notes = { 1.1: 'laptop', 1.2: 'same', 2.1: 'a short text', 3.1: 'only here' };
  p.sessions = { labs: { 'LAB-01': ['b'], 'LAB-02': ['c'] }, final48: { done: ['y'] } };
  p.daily = { day: '2027-01-04', done: ['cards'] };
  p.settings.examDate = '2027-06-01';
  p.settings.weeklyHours = 5;
  p.plan = { startDate: '2027-01-01', autoTarget: false };
});

test('combining keeps the work of both devices', () => {
  const both = mergeProgress(phone, laptop);
  assert.equal(both.attempts.length, 6);
  assert.deepEqual(both.attempts.map((attempt) => attempt.at), both.attempts.map((attempt) => attempt.at).sort());
  assert.deepEqual(Object.keys(both.lessons).sort(), ['1.1.1', '2.1.1']);
  assert.equal(both.lessons['1.1.1'].completedAt, at(1).toISOString(), 'the first completion counts');
  assert.deepEqual(both.notes, { 1.1: 'laptop\n\nphone', 1.2: 'same', 2.1: 'a short text', 3.1: 'only here' });
  assert.deepEqual(both.studyDays, ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05']);
  assert.deepEqual(both.sessions, { labs: { 'LAB-01': ['a', 'b'], 'LAB-02': ['c'] }, final48: { done: ['x', 'y'] } });
  assert.deepEqual(both.daily, { day: '2027-01-04', done: ['recall', 'cards'] });
  assert.deepEqual(both.newCards, { day: '2027-01-03', ids: ['F-1.1.1-01'] }, 'the same card on both devices is one new card');
  assert.equal(both.reviews['F-1.1.1-01'].step, 0, 'the same day: the harder grade');
  assert.equal(both.reviews[Q[0].id].last, '2027-01-05', 'the last review');
  assert.doesNotThrow(() => normalize(both));
});

test('new cards of the same day are added together, and an older day is dropped', () => {
  const device = (id, day) => progress((p) => { recordCard(p, id, 'good', at(day)); });
  assert.deepEqual(mergeProgress(device('F-1.1.1-01', 3), device('F-1.1.1-02', 3)).newCards, { day: '2027-01-03', ids: ['F-1.1.1-01', 'F-1.1.1-02'] });
  assert.deepEqual(mergeProgress(device('F-1.1.1-01', 3), device('F-1.1.1-02', 4)).newCards, { day: '2027-01-04', ids: ['F-1.1.1-02'] });
  assert.deepEqual(mergeProgress(emptyProgress(), device('F-1.1.1-02', 4)).newCards, { day: '2027-01-04', ids: ['F-1.1.1-02'] });
});

test('a mistake is fixed only by an answer after it', () => {
  const { mistakes } = mergeProgress(phone, laptop);
  assert.equal(mistakes[Q[0].id].resolvedAt, null, 'the laptop never knew this mistake, so it did not fix it');
  assert.equal(mistakes[Q[1].id].addedAt, at(4).toISOString());
  assert.equal(mistakes[Q[1].id].resolvedAt, at(5).toISOString());
  const again = structuredClone(phone);
  answer(again, Q[1], false, at(6));
  assert.equal(mergeProgress(again, laptop).mistakes[Q[1].id].resolvedAt, null, 'wrong again after the fix');
});

test('both devices end the same, and combining again changes nothing', () => {
  const [one, two] = [mergeProgress(phone, laptop), mergeProgress(laptop, phone)];
  const sorted = (p) => ({ ...shared(p), daily: { ...p.daily, done: [...p.daily.done].sort() } });
  assert.deepEqual(sorted(one), sorted(two));
  assert.deepEqual(mergeProgress(one, laptop), one);
  assert.deepEqual(mergeProgress(one, two), one);
  assert.deepEqual(mergeProgress(phone, phone), phone);
});

test('the study goal stays, and is taken over only when this device has none', () => {
  assert.equal(goalOf(mergeProgress(laptop, phone)).examDate, '2027-06-01');
  assert.equal(goalOf(mergeProgress(phone, laptop)).examDate, '2027-06-01');
  const other = structuredClone(phone);
  Object.assign(other.settings, { examDate: '2027-08-01', weeklyHours: 2, theme: 'dark' });
  const { settings } = mergeProgress(other, laptop);
  assert.deepEqual(settings, { examDate: '2027-08-01', weeklyHours: 2, theme: 'dark' });
});

test('a mock counts once, and a running mock is not copied', () => {
  const items = [question('M1-Q01', '1.1.1', 'One?'), question('M1-Q02', '2.1.1', 'Two?')];
  const running = progress((p) => { p.mockInProgress = newAttempt({ id: 'mock-1', minutes: 90, items }, at(2)); });
  const done = structuredClone(running);
  submitAttempt(done, done.mockInProgress.startedAt, items, at(2, 11));
  const noted = structuredClone(done);
  noted.mocks[0].reasons = { 'M1-Q01': 'gap' };

  assert.equal(mergeProgress(emptyProgress(), running).mockInProgress, null);
  assert.deepEqual(mergeProgress(running, emptyProgress()).mockInProgress, running.mockInProgress);
  const both = mergeProgress(running, done);
  assert.deepEqual([both.mockInProgress, both.mocks.length], [null, 1], 'finished on the other device');
  assert.deepEqual(mergeProgress(done, noted).mocks, noted.mocks);
  const second = progress((p) => {
    p.mockInProgress = newAttempt({ id: 'mock-1', minutes: 90, items }, at(1));
    submitAttempt(p, p.mockInProgress.startedAt, items, at(1, 11));
  });
  assert.deepEqual(mergeProgress(done, second).mocks.map((mock) => mock.startedAt), [at(1).toISOString(), at(2).toISOString()]);
});

test('store.mergeText saves the result, sees another tab, and refuses a damaged file', () => {
  const storage = memoryStorage();
  const [store, tab] = [createStore(storage), createStore(storage)];
  store.importText(JSON.stringify(phone));
  tab.update((p) => { p.notes['5.1'] = 'from the other tab'; });
  assert.throws(() => store.mergeText('{'), /not valid JSON/);
  assert.equal(store.mergeText(JSON.stringify(laptop)), true);
  const saved = createStore(storage).get();
  assert.equal(saved.attempts.length, 6);
  assert.equal(saved.notes['5.1'], 'from the other tab');
});
