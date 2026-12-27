// What changes between two visits, in a real browser: node tests/site/flows.mjs
// A content update keeps the progress, a running mock is on Today, exam changes can be read,
// the offline message, and the menu with the keyboard. Needs Playwright, like browser.mjs.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { realFiles } from '../helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const problems = [];

/** A site of its own for each test. `files` replaces data files, and mode 'broken' answers 503. */
async function visit(run) {
  const site = createSiteServer();
  const state = { files: {}, mode: 'ok' };
  const server = createServer((request, response) => {
    if (state.mode === 'broken') { response.writeHead(503).end(); return; }
    const path = new URL(request.url, 'http://x').pathname.slice(`${BASE}data/`.length);
    if (state.files[path]) response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(state.files[path]));
    else site.emit('request', request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const context = await browser.newContext({ viewport: { width: 380, height: 780 }, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (error) => problems.push(error.message));
  const home = `http://127.0.0.1:${server.address().port}${BASE}`;
  const go = async (hash, query = '') => { await page.goto('about:blank'); await page.goto(`${home}${query}${hash}`); await page.locator('main h1').waitFor(); };
  try { await run({ page, go, state, context }); } finally { await context.close(); server.closeAllConnections(); server.close(); }
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aifc01.progress')));
const main = (page, role, name) => page.locator('main').getByRole(role, { name });

const tests = {
  'page code that did not load can be tried again': () => visit(async ({ page, go }) => {
    await page.route('**/pages/labs.js', (route) => route.abort());
    await go('#/labs');
    await page.getByText('The code of this page did not load').waitFor();
    await page.unroute('**/pages/labs.js');
    const reloaded = page.waitForEvent('load');
    await main(page, 'button', 'Try again').click();
    await reloaded; // Safari and Firefox never load a failed script again without this
    await main(page, 'heading', 'Labs').waitFor();
  }),

  'a target date in the year 9999 is refused and freezes nothing': () => visit(async ({ page, go }) => {
    await go('#/plan');
    await page.getByLabel('Calculate the target date for me').uncheck();
    await page.locator('#exam-date').fill('9999-12-31');
    await main(page, 'button', 'Save').click();
    await page.getByText('within 5 years from today').waitFor();
    assert.equal(await saved(page), null);
  }),

  'Today shows the new day when the app wakes up': () => visit(async ({ page, go }) => {
    await page.clock.install({ time: new Date('2027-01-04T22:00:00') });
    await go('#/today');
    await page.evaluate(() => { window.old = true; window.dispatchEvent(new Event('focus')); });
    assert.equal(await page.evaluate(() => window.old), true, 'the same day: nothing happens');
    await page.clock.setSystemTime(new Date('2027-01-05T08:00:00'));
    const reloaded = page.waitForEvent('load');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await reloaded;
    await main(page, 'heading', 'Today').first().waitFor();
  }),

  'a change that is not saved is reported on every page, and the message goes away': () => visit(async ({ page, go }) => {
    await go('#/flashcards');
    await page.evaluate(() => { window.realSet = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    await page.locator('#theme-button').click();
    await page.locator('#notices').getByText('was not saved').waitFor();
    await page.evaluate(() => { Storage.prototype.setItem = window.realSet; });
    await page.locator('#theme-button').click();
    await page.locator('#notices').getByText('was not saved').waitFor({ state: 'detached' });
  }),

  'a content update keeps every answer, review, lesson, note and score': () => visit(async ({ page, go, state }) => {
    await go('#/today');
    await page.evaluate(async () => {
      const at = (path) => import(new URL(`js/${path}`, document.baseURI));
      const [{ store }, review, data, mock] = await Promise.all([at('core/store.js'), at('core/review.js'), at('core/data.js'), at('pages/mock.js')]);
      const [{ items }, exam] = await Promise.all([data.loadQuestions('1.1'), data.loadMock(1)]);
      const before = new Date(Date.now() - 9 * 86_400_000);
      store.update((p) => {
        review.completeLesson(p, '1.1.1', before);
        items.slice(0, 5).forEach((question) => review.recordAnswer(p, { question, selected: [], source: 'practice' }, before));
        review.recordCard(p, 'F-1.1.1-01', 'again', before);
        p.notes['1.1'] = 'My own note.';
        p.mockInProgress = mock.newAttempt(exam, before);
        mock.submitAttempt(p, p.mockInProgress.startedAt, exam.items, before);
      });
    });
    const old = await saved(page);

    // The new version: one question is gone, one is retired, one has a new text, and a new one comes first.
    const files = realFiles();
    const list = files['questions/1.1.json'].items;
    const [gone, retired, renamed] = list;
    renamed.stem = 'NEW WORDS for an old question?';
    retired.retired = true;
    files['questions/1.1.json'].items = [{ ...structuredClone(list[3]), id: 'Q-1.1.1-90', stem: 'A brand-new question?' }, ...list.filter((item) => item !== gone)];
    files['mocks/mock-1.json'].items[0].retired = true;
    files['lessons/1.1.json'].items[0].title = 'A new title';
    state.files = files;

    for (const hash of ['#/today', '#/progress', '#/mistakes', '#/plan', '#/notes/1.1', '#/learn/1.1.1', '#/mock', '#/quiz?session=due', '#/flashcards?session=today']) {
      await go(hash);
      assert.equal(await page.locator('.state-error').count(), 0, hash);
    }
    const now = await saved(page);
    for (const key of ['attempts', 'reviews', 'lessons', 'mistakes', 'notes', 'mocks', 'studyDays']) assert.deepEqual(now[key], old[key], key);
    await go('#/mistakes');
    await page.getByText('NEW WORDS for an old question?').waitFor();
    await page.getByText(`Question ${gone.id} is not available now.`).waitFor();
    await go('#/notes/1.1');
    assert.equal(await page.getByLabel('My notes').inputValue(), 'My own note.');
    await go(`#/mock/1/${Date.parse(old.mocks[0].startedAt)}`);
    await page.locator('.score', { hasText: '0 of 65' }).waitFor();
  }),

  'Today shows a running mock, and its report when the time ran out': () => visit(async ({ page, go }) => {
    const begin = (minutesAgo) => page.evaluate(async (minutes) => {
      const at = (path) => import(new URL(`js/${path}`, document.baseURI));
      const [{ store }, data, mock] = await Promise.all([at('core/store.js'), at('core/data.js'), at('pages/mock.js')]);
      const file = await data.loadMock(2);
      store.update((p) => { p.mocks = []; p.mockInProgress = mock.newAttempt(file, new Date(Date.now() - minutes * 60_000)); });
    }, minutesAgo);
    await go('#/today');
    assert.equal(await page.locator('.running-mock').count(), 0);
    await begin(10);
    await go('#/today');
    await page.getByText('Mock exam 2 is running').waitFor();
    await main(page, 'link', 'Go back to the exam').click();
    await page.locator('.exam-bar').waitFor();
    await go('#/settings');
    await begin(100);
    await go('#/today');
    await page.getByText('Mock exam 2 is over').waitFor();
    await main(page, 'link', 'See the report').click();
    await page.locator('.score', { hasText: '0 of 65' }).waitFor();
    assert.equal((await saved(page)).mocks.length, 1);
  }),

  'Updates: "I have read this" counts for the readiness check': () => visit(async ({ page, go, state }) => {
    const [first] = realFiles()['changelog.json'].entries;
    const change = { ...first, id: 'CHG-2027-01-04-01', date: '2027-01-04', kind: 'exam', level: 'high', title: 'New guide version 1.3', objectiveIds: ['1.1.1'], effectiveDate: '2027-02-04' };
    state.files['changelog.json'] = { schemaVersion: 1, entries: [change, first] };
    await go('#/progress');
    await page.getByText('1 to read.').waitFor();
    await go('#/updates');
    assert.equal(await main(page, 'button', /I have read this/).count(), 1, 'only exam changes have the button');
    await main(page, 'button', /I have read this/).click();
    await page.getByText('You have read this').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'You have read this');
    assert.deepEqual((await saved(page)).readChanges, [change.id]);
    await go('#/updates');
    await page.getByText('You have read this').waitFor();
    await go('#/progress');
    await page.getByText('You have read every change.').waitFor();
  }),

  'a message says when the saved copy is shown, and goes away': () => visit(async ({ page, go, state, context }) => {
    const text = page.locator('#notices', { hasText: 'You see the copy from your last visit' });
    await go('#/today', '?sw=1');
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20_000 });
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).active?.state === 'activated');
    assert.equal(await text.count(), 0);
    await context.setOffline(true);
    await text.waitFor();
    await page.reload();
    await text.waitFor();
    await context.setOffline(false);
    await text.waitFor({ state: 'detached' });
    state.mode = 'broken'; // the phone is online, but the site does not answer
    await page.reload();
    await text.waitFor();
    state.mode = 'ok';
    await page.reload();
    await page.locator('main h1').waitFor();
    await text.waitFor({ state: 'detached' });
  }),

  'menu: the keyboard and the Back button close it': () => visit(async ({ page, go }) => {
    await go('#/today');
    await page.evaluate(() => { location.hash = '#/learn'; });
    await page.getByRole('heading', { name: 'Learn', level: 1 }).waitFor();
    const menu = page.locator('#menu');
    await page.getByRole('button', { name: 'Menu' }).click();
    await menu.waitFor();
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-button');
    await page.keyboard.press('Enter');
    await menu.getByRole('link', { name: 'Settings' }).focus();
    await page.keyboard.press('Tab');
    await menu.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.goBack();
    await menu.waitFor({ state: 'hidden' });
  }),

  'a diagram fits on a narrow phone': () => visit(async ({ page, go }) => {
    for (const width of [320, 360, 380]) {
      await page.setViewportSize({ width, height: 700 });
      await go('#/learn/1.1.1');
      const [inside, box] = await page.evaluate(() => {
        const pre = document.querySelector('.lesson pre');
        pre.textContent = 'x'.repeat(38); // the longest line that the validator allows
        return [pre.scrollWidth, pre.clientWidth];
      });
      assert.ok(inside <= box, `${width} px: ${inside} > ${box}`);
    }
  }),
};
await Promise.all(Object.entries(tests).map(async ([name, run]) => {
  try { await run(); console.log(`ok   ${name}`); } catch (error) { problems.push(`${name}: ${error.message}`); console.log(`FAIL ${name}`); }
}));
await browser.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(problems.length ? `FAILED: ${problems.length} problems` : 'All passed');
process.exitCode = problems.length ? 1 : 0;
