import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLinks, findLinks, openLink } from '../../scripts/lib/links.mjs';

const answer = (status, url = '') => { const response = new Response(null, { status }); Object.defineProperty(response, 'url', { value: url }); return response; };
const sleep = async () => {};
const web = (pages) => async (link) => { const page = pages[link] ?? 200; if (page instanceof Error) throw page; return typeof page === 'string' ? answer(200, page) : answer(page, link); };

test('links are found once, with every file that uses them', () => {
  const links = findLinks({
    'a.json': '{"text": "See [x](https://aws.amazon.com/a/#part).", "sourceUrls": ["https://aws.amazon.com/b"]}',
    'b.js': "const a = 'https://aws.amazon.com/a/'; const b = `https://aws.amazon.com/${id}`; // http://no",
  });
  assert.deepEqual([...links], [['https://aws.amazon.com/a/', ['a.json', 'b.js']], ['https://aws.amazon.com/b', ['a.json']]]);
});

test('only a page that is gone in every try is dead', async () => {
  const kind = async (...statuses) => (await openLink('https://e.com/a', { sleep, fetch: async () => { const next = statuses.length > 1 ? statuses.shift() : statuses[0]; if (next instanceof Error) throw next; return answer(next, 'https://e.com/a'); } })).kind;
  assert.equal(await kind(404), 'dead');
  assert.equal(await kind(404, 200), 'ok');
  assert.equal(await kind(503, 404), 'unopened');
  assert.equal(await kind(403), 'unopened');
  assert.equal(await kind(new Error('no network')), 'unopened');
  assert.equal((await openLink('https://e.com/a', { sleep, fetch: web({ 'https://e.com/a': 'https://www.e.com/a/' }) })).kind, 'ok');
  assert.equal((await openLink('https://e.com/a', { sleep, fetch: web({ 'https://e.com/a': 'https://e.com/' }) })).kind, 'moved');
});

function hub(open = []) {
  const calls = [];
  return { calls, ensureLabel: async (name) => { calls.push(['label', name]); }, openIssues: async () => open,
    createIssue: async (issue) => { calls.push(['create', issue]); return { url: 'new' }; }, comment: async (number, body) => { calls.push(['comment', number, body]); } };
}
const texts = { 'a.json': '"https://e.com/1" "https://e.com/2" "https://e.com/3" "https://e.com/4" "https://e.com/5"' };

test('a dead link opens one issue, and later runs add a comment', async () => {
  const fetch = web({ 'https://e.com/1': 404 });
  const first = hub();
  const { exitCode, report } = await checkLinks({ texts, fetch, sleep, github: first });
  assert.equal(exitCode, 0);
  assert.match(report, /5 links: 4 work, 0 moved, 1 dead, 0 not opened/);
  const [, issue] = first.calls.find(([name]) => name === 'create');
  assert.match(issue.title, /^1 outside link does not work/);
  assert.match(issue.body, /https:\/\/e\.com\/1 \(status 404\): a\.json/);
  const later = hub([{ number: 7, url: 'old', texts: [issue.body] }]);
  await checkLinks({ texts, fetch, sleep, github: later });
  assert.deepEqual(later.calls.map(([name]) => name), ['label', 'comment']);
});

test('no issue when all works, or when the network does not work', async () => {
  const fine = hub();
  assert.equal((await checkLinks({ texts, fetch: web({}), sleep, github: fine })).exitCode, 0);
  const down = hub();
  const { exitCode, report } = await checkLinks({ texts: { ...texts, 'b.json': '"https://e.com/6"' }, sleep, github: down,
    fetch: web({ 'https://e.com/1': 404, 'https://e.com/2': 503, 'https://e.com/3': new Error('x') }) });
  assert.equal(exitCode, 1);
  assert.match(report, /not reliable/);
  assert.deepEqual([fine.calls, down.calls], [[], []]);
});
