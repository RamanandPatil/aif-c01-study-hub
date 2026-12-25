import test from 'node:test';
import assert from 'node:assert/strict';
import { GAPS, dueItems, gradeFromAnswer, mastery, nextReview } from '../../site/js/core/review.js';
import { addDays, dayString, daysBetween, isDay } from '../../site/js/core/dates.js';
import { emptyProgress } from '../../site/js/core/store.js';

const today = '2026-12-25';

test('good reviews follow 1, 3, 7, 14 and 30 days, then stay at 30', () => {
  let record = null;
  let day = today;
  const gaps = [];
  for (let i = 0; i < 6; i += 1) {
    record = nextReview(record, 'good', { today: day });
    gaps.push(daysBetween(day, record.due));
    day = record.due;
  }
  assert.deepEqual(gaps, [...GAPS, 30]);
});

test('again goes back to day 1, hard repeats the gap, easy skips one', () => {
  const record = { step: 2, due: today, last: '2026-12-18' };
  assert.equal(nextReview(record, 'again', { today }).due, '2026-12-26');
  assert.equal(nextReview(record, 'hard', { today }).due, '2027-01-01');
  assert.equal(nextReview(record, 'good', { today }).due, '2027-01-08');
  assert.equal(nextReview(record, 'easy', { today }).due, '2027-01-24');
});

test('a new item starts at day 1, or day 3 when easy', () => {
  assert.equal(nextReview(null, 'hard', { today }).due, '2026-12-26');
  assert.equal(nextReview(null, 'good', { today }).due, '2026-12-26');
  assert.equal(nextReview(null, 'easy', { today }).due, '2026-12-28');
});

test('gaps get shorter when the exam is close', () => {
  const record = { step: 3, due: today, last: today };
  assert.equal(nextReview(record, 'good', { today, examDate: '2027-01-04' }).due, '2026-12-30');
  assert.equal(nextReview(record, 'good', { today, examDate: '2026-12-26' }).due, '2026-12-26');
  assert.equal(nextReview(record, 'good', { today, examDate: '2026-12-01' }).due, '2027-01-24');
});

test('an unknown grade is an error', () => {
  assert.throws(() => nextReview(null, 'perfect', { today }));
});

test('a correct guess counts as weak', () => {
  assert.equal(gradeFromAnswer({ correct: true, confidence: 'guess' }), 'again');
  assert.equal(gradeFromAnswer({ correct: false, confidence: 'sure' }), 'again');
  assert.equal(gradeFromAnswer({ correct: true, confidence: 'unsure' }), 'hard');
  assert.equal(gradeFromAnswer({ correct: true, confidence: 'sure' }), 'good');
});

test('due items are today or earlier, oldest first', () => {
  const reviews = { a: { due: '2026-12-25' }, b: { due: '2026-12-26' }, c: { due: '2026-12-20' } };
  assert.deepEqual(dueItems(reviews, today), ['c', 'a']);
});

test('dates cross months, years and daylight saving', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysBetween('2027-03-01', '2027-04-01'), 31);
  assert.equal(dayString(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(isDay('2026-02-30'), false);
});

function studied({ days, correct = [true, true, true, true, true], confidence = 'sure', source = 'practice' }) {
  const progress = emptyProgress();
  progress.lessons['1.1.1'] = { completedAt: '2026-12-01T10:00:00.000Z' };
  progress.attempts = correct.map((right, i) => ({
    itemId: `Q-1.1.1-0${i + 1}`, objectiveId: '1.1.1', source, correct: right, confidence,
    at: `${addDays('2026-12-01', days)}T10:0${i}:00.000Z`,
  }));
  return progress;
}

test('mastery needs the lesson, five good answers and a later review', () => {
  assert.equal(mastery(emptyProgress(), '1.1.1').state, 'empty');
  assert.equal(mastery(studied({ days: 7 }), '1.1.1').state, 'full');
  assert.equal(mastery(studied({ days: 6 }), '1.1.1').state, 'part');
  assert.equal(mastery(studied({ days: 7, correct: [true, true, true, true] }), '1.1.1').state, 'part');
  assert.equal(mastery(studied({ days: 7, correct: [false, true, true, true, true] }), '1.1.1').state, 'part');
  assert.equal(mastery(studied({ days: 7, confidence: 'guess' }), '1.1.1').state, 'part');
  assert.equal(mastery(studied({ days: 7, source: 'beyond' }), '1.1.1').recentOk, false);
});
