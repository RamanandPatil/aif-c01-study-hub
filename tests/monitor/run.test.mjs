import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runMonitor } from '../../monitor/lib/run.mjs';
import { readData } from '../../scripts/lib/content.mjs';
import { validateData as validate } from '../../scripts/lib/validate.mjs';
import { errorPage, samplePages, url } from './pages.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));

/** GitHub in memory. `fail` makes every write fail. */
function fakeGitHub() {
  const issues = [];
  const hub = {
    issues, labels: new Set(), fail: false,
    write() { if (hub.fail) throw new Error('GitHub said 503'); },
    async ensureLabel(name) { hub.write(); hub.labels.add(name); },
    async openIssues(label) { return issues.filter((issue) => issue.open && issue.label === label).map((issue) => ({ number: issue.number, url: issue.url, title: issue.title, texts: [issue.body, ...issue.comments] })); },
    async createIssue({ title, body, label }) {
      hub.write();
      const number = issues.length + 1;
      issues.push({ number, url: `https://github.com/x/y/issues/${number}`, title, body, label, comments: [], open: true });
      return { number, url: issues.at(-1).url };
    },
    async comment(number, body) { hub.write(); issues[number - 1].comments.push(body); },
    async retitle(number, title) { hub.write(); issues[number - 1].title = title; },
  };
  return hub;
}

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'monitor-'));
  t.after(() => rm(root, { recursive: true }));
  await cp(join(REPO, 'site/data'), join(root, 'site/data'), { recursive: true });
  await cp(join(REPO, 'monitor/sources.json'), join(root, 'monitor/sources.json'));
  // Start from a clean state, whatever the real monitor saved in the repo.
  const put = (name, value) => writeFile(join(root, 'site/data', name), JSON.stringify({ schemaVersion: 1, ...value }));
  await put('monitor-status.json', { guideVersion: '1.2', guidePublished: '2026-10-29', lastRun: null, lastSuccess: null, sources: [] });
  await put('review-flags.json', { flags: [] });
  await put('changelog.json', { entries: [] });

  const world = { pages: samplePages(), github: fakeGitHub(), day: 26, fetches: [], waits: [], root };
  world.fetch = async (address, options) => {
    world.fetches.push({ address, options });
    const page = world.pages[address];
    if (page instanceof Error) throw page;
    if (typeof page === 'function') return page();
    return page === undefined ? new Response(errorPage, { status: 404 }) : new Response(page);
  };
  world.run = (options = {}) => {
    world.fetches.length = 0;
    world.now = new Date(Date.UTC(2026, 11, world.day, 3, 43));
    world.day += 1;
    return runMonitor({ root, fetch: world.fetch, github: world.github, now: () => world.now, sleep: async (ms) => { world.waits.push(ms); }, ...options });
  };
  world.data = async (name) => JSON.parse(await readFile(join(root, 'site/data', name), 'utf8'));
  world.valid = async () => {
    const { files } = await readData(join(root, 'site/data'));
    return validate(files).errors;
  };
  return world;
}

/** Every file under the folder, for "nothing changed" checks. */
async function snapshot(root) {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(await Promise.all(files.map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    return [path, await readFile(path, 'utf8')];
  })));
}
const change = (world, name, from, to) => {
  const before = world.pages[url(name)];
  world.pages[url(name)] = before.replace(from, to);
  assert.notEqual(world.pages[url(name)], before);
};
const newVersion = (world) => change(world, 'aif-01-revisions', '2026 | \n\n', '2026 | \n| 1.3 | January 10, 2027 | \n\n');

test('the first run saves snapshots and raises no issue', async (t) => {
  const world = await setup(t);
  const result = await world.run();
  assert.equal(result.exitCode, 0);
  assert.equal(world.github.issues.length, 0);
  assert.equal((await readdir(join(world.root, 'monitor/snapshots'))).length, 12);
  const status = await world.data('monitor-status.json');
  assert.equal(status.lastRun, '2026-12-26T03:43:00.000Z');
  assert.equal(status.lastSuccess, status.lastRun);
  assert.equal(status.sources.length, 12);
  assert.deepEqual((await world.data('changelog.json')).entries, []);
  assert.deepEqual(await world.valid(), []);
});

test('no change: only the times move', async (t) => {
  const world = await setup(t);
  await world.run();
  const before = await snapshot(world.root);
  await world.run();
  const after = await snapshot(world.root);
  const changed = Object.keys(after).filter((path) => after[path] !== before[path]);
  assert.deepEqual(changed.map((path) => path.split('/').at(-1)), ['monitor-status.json']);
  assert.equal((await world.data('monitor-status.json')).lastSuccess, '2026-12-27T03:43:00.000Z');
  assert.equal(world.github.issues.length, 0);
});

test('a new version opens one issue, then saves everything', async (t) => {
  const world = await setup(t);
  await world.run();
  newVersion(world);
  await world.run();
  const [issue, ...others] = world.github.issues;
  assert.deepEqual(others, []);
  assert.equal(issue.label, 'exam-update');
  assert.match(issue.title, /High.*1\.3/);
  for (const text of ['High', '1.3', 'January 10, 2027', 'aif-01-revisions.html', '2027-02-10']) assert.ok(issue.body.includes(text), text);
  const status = await world.data('monitor-status.json');
  assert.deepEqual([status.guideVersion, status.guidePublished], ['1.3', '2027-01-10']);
  const [entry] = (await world.data('changelog.json')).entries;
  assert.deepEqual([entry.id, entry.level, entry.kind, entry.issueUrl, entry.effectiveDate], ['CHG-2026-12-27-01', 'high', 'exam', issue.url, '2027-02-10']);
  assert.deepEqual(await world.valid(), []);
  await world.run();
  assert.equal(world.github.issues.length, 1);
  assert.equal(issue.comments.length, 0);
});

test('a changed objective gets a Verify flag', async (t) => {
  const world = await setup(t);
  await world.run();
  change(world, 'ai-practitioner-01-domain1', '+ Core AI terms (', '+ Core AI terms and history (');
  await world.run();
  assert.match(world.github.issues[0].body, /1\.1\.1/);
  const [entry] = (await world.data('changelog.json')).entries;
  assert.deepEqual((await world.data('review-flags.json')).flags.map((flag) => [flag.objectiveId, flag.changeId]), [['1.1.1', entry.id]]);
  assert.deepEqual(await world.valid(), []);
});

test('an added objective shifts the saved IDs, and heals after the syllabus is updated', async (t) => {
  const world = await setup(t);
  await world.run();
  change(world, 'ai-practitioner-01-domain1', '+ Core AI terms (', '+ Describe quantum teapots.\n+ Core AI terms (');
  await world.run();
  const map = async () => JSON.parse(await readFile(join(world.root, 'monitor/objective-map.json'), 'utf8'))['1.1'];
  assert.deepEqual(await map(), [null, '1.1.1', '1.1.2', '1.1.3', '1.1.4', '1.1.5']);
  const syllabus = await world.data('syllabus.json');
  syllabus.domains[0].tasks[0].objectives.unshift({ id: '1.1.6', title: 'Teapots', terms: ['teapot'] });
  await writeFile(join(world.root, 'site/data/syllabus.json'), JSON.stringify(syllabus));
  await world.run();
  assert.deepEqual(await map(), ['1.1.6', '1.1.1', '1.1.2', '1.1.3', '1.1.4', '1.1.5']);
});

test('a second change is added to the open issue as a comment', async (t) => {
  const world = await setup(t);
  await world.run();
  change(world, 'aif-01-in-scope-services', '+ Amazon Comprehend', '+ Amazon Comprehend\n+ Amazon Teapot');
  await world.run();
  newVersion(world);
  await world.run();
  const [issue, ...others] = world.github.issues;
  assert.deepEqual(others, []);
  assert.match(issue.body, /Amazon Teapot/);
  assert.equal(issue.comments.length, 1);
  assert.match(issue.comments[0], /1\.3/);
  assert.match(issue.title, /High/);
  const { entries } = await world.data('changelog.json');
  assert.deepEqual(entries.map((entry) => entry.level), ['high', 'medium']);
  assert.deepEqual(await world.valid(), []);
});

test('if the issue cannot be saved, the change is found again and reported once', async (t) => {
  const world = await setup(t);
  await world.run();
  newVersion(world);
  world.github.fail = true;
  const result = await world.run();
  assert.equal(result.exitCode, 1);
  const status = await world.data('monitor-status.json');
  assert.deepEqual([status.guideVersion, status.lastRun.slice(0, 10), status.lastSuccess.slice(0, 10)], ['1.2', '2026-12-27', '2026-12-26']);
  assert.deepEqual((await world.data('changelog.json')).entries, []);
  world.github.fail = false;
  await world.run();
  assert.equal(world.github.issues.length, 1);
  assert.equal((await world.data('changelog.json')).entries.length, 1);
});

test('if saving the files failed after the issue, the next run does not repeat it', async (t) => {
  const world = await setup(t);
  await world.run();
  const saved = await snapshot(world.root);
  newVersion(world);
  await world.run();
  for (const [path, text] of Object.entries(saved)) await writeFile(path, text); // the push never arrived
  await world.run();
  assert.equal(world.github.issues.length, 1);
  assert.equal(world.github.issues[0].comments.length, 0);
  assert.equal((await world.data('changelog.json')).entries[0].issueUrl, world.github.issues[0].url);
});

test('an error page and an empty page are failed checks, not changes', async (t) => {
  const world = await setup(t);
  await world.run();
  for (const bad of [errorPage, '', undefined, new Error('network down')]) {
    const good = world.pages[url('ai-practitioner-01-domain2')];
    const saved = await readFile(join(world.root, 'monitor/snapshots/domain2.txt'), 'utf8');
    world.pages[url('ai-practitioner-01-domain2')] = bad;
    const result = await world.run();
    assert.equal(result.exitCode, 0);
    assert.equal(world.fetches.filter((call) => call.address === url('ai-practitioner-01-domain2')).length, 4, 'one try and 3 retries');
    assert.doesNotMatch(result.report, /No changes found/);
    const status = await world.data('monitor-status.json');
    assert.notEqual(status.lastSuccess, status.lastRun);
    const row = status.sources.find((entry) => entry.id === 'domain2');
    assert.ok(row.failedRuns >= 1 && row.lastError);
    assert.equal(await readFile(join(world.root, 'monitor/snapshots/domain2.txt'), 'utf8'), saved);
    world.pages[url('ai-practitioner-01-domain2')] = good;
    await world.run();
    assert.equal((await world.data('monitor-status.json')).sources.find((entry) => entry.id === 'domain2').failedRuns, 0);
  }
  assert.equal(world.github.issues.length, 0);
});

test('a page that fails on the first run gets its snapshot later, without an issue', async (t) => {
  const world = await setup(t);
  const good = world.pages[url('aif-01-revisions')];
  world.pages[url('aif-01-revisions')] = '';
  await world.run();
  assert.equal((await world.data('monitor-status.json')).lastSuccess, null);
  world.pages[url('aif-01-revisions')] = good;
  await world.run();
  assert.equal((await readdir(join(world.root, 'monitor/snapshots'))).length, 12);
  assert.equal(world.github.issues.length, 0);
});

test('3 failed runs in a row open one monitor-broken issue', async (t) => {
  const world = await setup(t);
  await world.run();
  const good = world.pages[url('ai-practitioner-01')];
  world.pages[url('ai-practitioner-01')] = '';
  await world.run();
  await world.run();
  assert.equal(world.github.issues.length, 0);
  await world.run();
  await world.run();
  assert.deepEqual(world.github.issues.map((issue) => issue.label), ['monitor-broken']);
  assert.match(world.github.issues[0].body, /ai-practitioner-01\.md/);
  assert.equal(world.github.issues[0].comments.length, 0);
  world.pages[url('ai-practitioner-01')] = good;
  await world.run();
  assert.equal((await world.data('monitor-status.json')).sources.find((entry) => entry.id === 'guide').brokenIssueUrl, undefined);
});

test('an extra page that fails does not block the successful check', async (t) => {
  const world = await setup(t);
  world.pages['https://aws.amazon.com/certification/coming-soon/'] = undefined;
  for (let i = 0; i < 4; i += 1) await world.run();
  const status = await world.data('monitor-status.json');
  assert.equal(status.lastSuccess, status.lastRun);
  assert.equal(status.sources.find((entry) => entry.id === 'coming-soon').failedRuns, 4);
  assert.equal(world.github.issues.length, 0);
});

test('a change is downloaded twice, and a page that flips back is not reported', async (t) => {
  const world = await setup(t);
  await world.run();
  const good = world.pages[url('aif-01-revisions')];
  newVersion(world);
  const changed = world.pages[url('aif-01-revisions')];
  let calls = 0;
  world.pages[url('aif-01-revisions')] = () => { calls += 1; return new Response(calls === 1 ? changed : good); };
  world.waits.length = 0;
  await world.run();
  assert.equal(calls, 2);
  assert.ok(world.waits.some((ms) => ms >= 10_000));
  assert.equal(world.github.issues.length, 0);
  const row = (await world.data('monitor-status.json')).sources.find((entry) => entry.id === 'revisions');
  assert.equal(row.failedRuns, 1);
  assert.match(row.lastError, /different/);
});

test('--dry-run changes nothing', async (t) => {
  const world = await setup(t);
  let before = await snapshot(world.root);
  await world.run({ dryRun: true });
  assert.deepEqual(await snapshot(world.root), before);
  await world.run();
  newVersion(world);
  before = await snapshot(world.root);
  const result = await world.run({ dryRun: true, github: null });
  assert.deepEqual(await snapshot(world.root), before);
  assert.match(result.report, /1\.3/);
  assert.equal(world.github.issues.length, 0);
});

test('a changelog entry with a later date stays on top', async (t) => {
  const world = await setup(t);
  await world.run();
  const later = { id: 'CHG-2027-05-01-01', date: '2027-05-01', kind: 'content', level: 'low', title: 'Later', summary: 'Text.', objectiveIds: [], sourceUrl: 'https://docs.aws.amazon.com/', issueUrl: null, effectiveDate: null };
  await writeFile(join(world.root, 'site/data/changelog.json'), JSON.stringify({ schemaVersion: 1, entries: [later] }));
  newVersion(world);
  await world.run();
  assert.deepEqual((await world.data('changelog.json')).entries.map((entry) => entry.date), ['2027-05-01', '2026-12-27']);
  assert.deepEqual(await world.valid(), []);
});

test('each request has a timeout and a clear user agent', async (t) => {
  const world = await setup(t);
  await world.run();
  for (const { options } of world.fetches) {
    assert.match(options.headers['user-agent'], /AIF-C01/i);
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('the report says what was read, and where AWS and the site differ', async (t) => {
  const world = await setup(t);
  const { report } = await world.run({ dryRun: true });
  assert.match(report, /Read: 5 weightings, \d+ tasks? with \d+ points/);
  assert.match(report, /AWS is different from the site:/, 'the sample service list is shorter than the real one');
  world.pages[url('aif-01-in-scope-services')] = '';
  assert.match((await world.run({ dryRun: true })).report, /Not read: in-scope services\./);
});

test('snapshots with Windows line ends are not a change', async (t) => {
  const world = await setup(t);
  await world.run();
  const path = join(world.root, 'monitor/snapshots/guide.txt');
  await writeFile(path, (await readFile(path, 'utf8')).replaceAll('\n', '\r\n'));
  assert.match((await world.run()).report, /No changes found/);
});
