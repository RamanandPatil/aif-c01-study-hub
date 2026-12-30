import test from 'node:test';
import assert from 'node:assert/strict';
import { createStopwatch, paceReport } from '../../site/js/core/pace.js';
import { emptyProgress, normalize } from '../../site/js/core/store.js';
import { newAttempt, submitAttempt } from '../../site/js/pages/mock.js';
import { testMock } from '../exam/fixture.mjs';

const mock = testMock();
const start = new Date('2027-01-10T10:00:00.000Z');
const id = (n) => mock.items[n - 1].id;

test('the stopwatch adds up visits, and leaves out sleep and hidden time', () => {
  let time = 0;
  const watch = createStopwatch(() => time);
  const attempt = { times: {} };
  const run = (seconds, visible = true) => { for (let i = 0; i < seconds * 2; i += 1) { time += 500; watch.tick(visible); } };
  watch.show('A'); run(30); watch.saveTo(attempt);
  watch.show('B'); run(10); time += 600_000; watch.tick(); run(5); run(20, false); watch.saveTo(attempt);
  watch.show(null); run(60); watch.saveTo(attempt);
  watch.show('A'); run(12); time -= 3_600_000; watch.tick(); watch.saveTo(attempt); watch.saveTo(attempt);
  assert.deepEqual(attempt.times, { A: 42_000, B: 15_000 });
  const old = {};
  watch.show('A'); run(3); watch.saveTo(old);
  assert.deepEqual(old, {}, 'an attempt from before version 6 is not measured halfway');
});

function finished(times, change = () => {}) {
  const progress = emptyProgress();
  progress.mockInProgress = { ...newAttempt(mock, start), times };
  for (const q of mock.items) progress.mockInProgress.answers[q.id] = [...q.correct];
  change(progress.mockInProgress);
  return { progress, attempt: submitAttempt(progress, start.toISOString(), mock.items, new Date(start.getTime() + 70 * 60_000)) };
}

test('pace: slow, rushed and unopened questions', () => {
  const times = Object.fromEntries(mock.items.slice(0, 60).map((q) => [q.id, 60_000]));
  Object.assign(times, { [id(3)]: 200_000, [id(7)]: 300_400, [id(8)]: 124_000, [id(9)]: 126_000, [id(11)]: 15_000, [id(12)]: 15_000, [id(13)]: 15_000 });
  const { attempt, progress } = finished(times, (running) => {
    running.answers[id(7)] = ['b'];
    running.answers[id(11)] = ['b'];
    running.answers[id(13)] = [];
    for (let n = 61; n <= 65; n += 1) running.answers[id(n)] = [];
  });
  const pace = paceReport(attempt, mock.items);
  assert.deepEqual([pace.target, pace.limit], [83, 125]);
  assert.deepEqual(pace.slow.map(({ number, seconds, right }) => [number, seconds, right]), [[7, 300, false], [3, 200, true], [9, 126, true]]);
  assert.deepEqual([pace.slowSeconds, pace.slowRight, pace.rushed, pace.unopened, pace.secondsLeft], [626, 2, 1, 5, 1200]);
  assert.deepEqual(normalize(structuredClone(progress)), progress, 'export and import keep the times');
});

test('an attempt from an older version has no pace, and stays valid', () => {
  const { attempt, progress } = finished({}, (running) => { delete running.times; });
  assert.equal(paceReport(attempt, mock.items), null);
  assert.doesNotThrow(() => normalize({ ...progress, version: 5 }));
});

test('damaged times: a running exam goes on without them, and a finished one is refused', () => {
  const running = newAttempt(mock, start);
  for (const times of ['x', { a: -1 }, { a: '5' }, { a: null }, []]) {
    const { times: gone, ...rest } = normalize({ ...emptyProgress(), mockInProgress: { ...running, times } }).mockInProgress;
    assert.equal(gone, undefined);
    assert.deepEqual({ ...rest, times: {} }, running);
  }
  const { progress } = finished({});
  assert.throws(() => normalize({ ...progress, mocks: [{ ...progress.mocks[0], times: { a: -1 } }] }), /damaged/);
});
