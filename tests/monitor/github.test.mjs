import assert from 'node:assert/strict';
import test from 'node:test';
import { createGitHub } from '../../monitor/lib/github.mjs';
import { fenced } from '../../monitor/lib/report.mjs';

function api(replies) {
  const calls = [];
  const fetch = async (url, { method = 'GET', body, headers }) => {
    calls.push({ method, path: url.replace('https://api.github.com/repos/o/r', ''), body: body && JSON.parse(body), headers });
    const [status, json] = replies(calls.at(-1));
    return new Response(JSON.stringify(json), { status });
  };
  return { calls, hub: createGitHub({ fetch, repo: 'o/r', token: 't', assignee: 'o' }) };
}

test('a missing label is created, an existing one is left alone', async () => {
  const missing = api(({ method }) => (method === 'GET' ? [404, {}] : [201, {}]));
  await missing.hub.ensureLabel('exam-update');
  assert.deepEqual(missing.calls.map((call) => call.method), ['GET', 'POST']);
  assert.equal(missing.calls[1].body.name, 'exam-update');
  const present = api(() => [200, {}]);
  await present.hub.ensureLabel('exam-update');
  assert.equal(present.calls.length, 1);
});

test('the issue is assigned, and still created when the assignee is refused', async () => {
  const { calls, hub } = api(({ method, body }) => (body?.assignees ? [422, { message: 'bad assignee' }] : [201, { number: 7, html_url: 'https://github.com/o/r/issues/7' }]));
  assert.deepEqual(await hub.createIssue({ title: 'T', body: 'B', label: 'exam-update' }), { number: 7, url: 'https://github.com/o/r/issues/7' });
  assert.deepEqual(calls[0].body.assignees, ['o']);
  assert.deepEqual(calls[1].body.labels, ['exam-update']);
});

test('open issues come with their comments, without pull requests and without texts of strangers', async () => {
  const bot = { login: 'github-actions[bot]' };
  const { hub } = api(({ path }) => (path.includes('/comments')
    ? [200, [{ body: 'second', user: bot }, { body: 'from the owner', user: { login: 'O' } }, { body: 'fake', user: { login: 'stranger' } }, { body: 'ghost', user: null }]]
    : [200, [{ number: 1, title: 'A', body: 'first', html_url: 'u', comments: 4, user: bot }, { number: 2, pull_request: {}, user: bot }, { number: 3, title: 'B', body: 'fake', html_url: 'v', comments: 0, user: { login: 'stranger' } }]]));
  assert.deepEqual(await hub.openIssues('exam-update'), [{ number: 1, url: 'u', title: 'A', texts: ['first', 'second', 'from the owner'] }]);
});

test('a failed call throws, so nothing is saved', async () => {
  const { hub } = api(() => [503, { message: 'down' }]);
  await assert.rejects(hub.comment(1, 'x'), /503/);
});

test('page text cannot leave its code block', () => {
  const text = fenced('a\n```\n@someone');
  assert.ok(text.startsWith('````'));
  assert.ok(text.endsWith('````'));
});
