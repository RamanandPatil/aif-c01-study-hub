import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, monitorHealth } from '../../site/js/pages/updates.js';

const now = new Date('2026-12-26T12:00:00Z');
const status = (lastSuccess, extra = {}) => ({ guideVersion: '1.2', lastRun: lastSuccess, lastSuccess, sources: [], ...extra });

test('warns when no successful check ever happened', () => {
  assert.equal(monitorHealth(status(null), '1.2', now)[0].kind, 'warning');
  assert.match(monitorHealth(status(null), '1.2', now)[0].text, /has not run/);
  const failed = status(null, { lastRun: '2026-12-26T03:43:00Z' });
  assert.match(monitorHealth(failed, '1.2', now)[0].text, /ran, but/);
});

test('warns only after more than 7 days without a successful check', () => {
  assert.deepEqual(monitorHealth(status('2026-12-19T12:00:00Z'), '1.2', now), []);
  const [message] = monitorHealth(status('2026-12-19T11:59:00Z'), '1.2', now);
  assert.equal(message.kind, 'warning');
  assert.match(message.text, /7 days/);
});

test('warns when AWS has another guide version than the site', () => {
  const [message] = monitorHealth(status('2026-12-26T03:43:00Z', { guideVersion: '1.3' }), '1.2', now);
  assert.match(message.text, /1\.3/);
  assert.match(message.text, /check-updates/);
});

test('says how long ago in plain words', () => {
  assert.equal(ago('2026-12-26T11:30:00Z', now), 'less than an hour ago');
  assert.equal(ago('2026-12-26T10:30:00Z', now), '1 hour ago');
  assert.equal(ago('2026-12-24T11:00:00Z', now), '2 days ago');
});
