// The confidence features in a real browser: node tests/insights/browser.mjs [screenshot folder]
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.
// Uses the real questions. The clock is moved by hand.

import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const server = createSiteServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const browser = await chromium.launch();
const problems = [];

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 380, height: 780 }, hasTouch: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.clock.install({ time: new Date('2027-01-20T09:00:00') });
  return page;
}
const go = async (page, hash) => { await page.goto(`${home}${hash}`); await page.locator('main h1').waitFor(); };
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aifc01.progress')));
async function look(page, name, selector = null) {
  const found = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('main button, main input, main select, main summary, main a:not(p a)')]
      .filter((el) => el.checkVisibility()).filter((el) => { const box = el.getBoundingClientRect(); return box.width < 43.9 || box.height < 43.9; })
      .map((el) => el.outerHTML.slice(0, 90)),
  }));
  if (found.sideways > 0) problems.push(`${name}: scrolls sideways by ${found.sideways} px`);
  for (const html of found.small) problems.push(`${name}: small tap target ${html}`);
  if (shots) await (selector ? page.locator(selector) : page).screenshot({ path: join(shots, `${name}.png`), ...(selector ? {} : { fullPage: true }) });
}
const step = async (name, run) => { try { await run(); console.log(`ok   ${name}`); } catch (error) { problems.push(`${name}: ${error.message}`); console.log(`FAIL ${name}`); } };

/** Six weeks of study: a diagnostic, then practice that is good in Domain 1 and too sure in Domain 3. */
const study = (page) => page.evaluate(async () => {
  const at = (path) => import(new URL(`js/${path}`, document.baseURI));
  const [{ store }, review, data, scoring] = await Promise.all([at('core/store.js'), at('core/review.js'), at('core/data.js'), at('core/scoring.js')]);
  const tasks = (await data.loadSyllabus()).domains.flatMap((domain) => domain.tasks.map((task) => task.id));
  const files = await Promise.all(tasks.map(data.loadQuestions));
  const { items } = await data.loadDiagnostic();
  const pick = (question, right) => (right ? question.correct : [question.options.find((o) => !question.correct.includes(o.id)).id]);
  store.update((p) => {
    const start = new Date('2026-12-10T10:00:00');
    items.forEach((question, i) => review.recordAnswer(p, { question, selected: pick(question, i % 5 < 2), confidence: i % 2 ? 'guess' : 'unsure', source: 'diagnostic' }, start));
    const { correct, total, percent, byDomain } = scoring.scoreQuestions(items, Object.fromEntries(items.map((q, i) => [q.id, pick(q, i % 5 < 2)])));
    p.diagnostic = { completedAt: start.toISOString(), correct, total, percent, byDomain };
    files.forEach((file, t) => data.active(file.items).slice(0, t === 13 ? 2 : 12).forEach((question, i) => review.recordAnswer(p, {
      question, selected: pick(question, i % (tasks[t].startsWith('3') ? 3 : 11) !== 0), confidence: i % 6 === 5 ? 'unsure' : 'sure', source: 'practice',
    }, new Date(start.getTime() + (t * 20 + i + 1) * 3_600_000))));
  });
});

const progressPage = (name, options) => step(`progress, ${name}: before and now, and the confidence report`, async () => {
  const page = await open(options);
  await go(page, '#/progress');
  await page.getByText('Take the diagnostic first').waitFor();
  await page.getByText('This appears after your first questions').waitFor();
  await study(page);
  await go(page, '#/today');
  await go(page, '#/progress');
  assert.equal(await page.locator('.before .domain-scores li').count(), 5);
  await page.locator('.before').getByText('On new questions you are now at').waitFor();
  assert.match(await page.locator('.topics h4').first().innerText(), /^3\./, 'the topic with the most mistakes comes first');
  await page.locator('.trusted li', { hasText: '1.1 ' }).waitFor();
  await look(page, `progress-${name}`);
  if (shots) { await look(page, `before-${name}`, '.before'); await look(page, `confidence-${name}`, '.confidence'); }
  await page.locator('.topics').first().getByRole('link', { name: /Take a quiz on 3\./ }).first().click();
  await page.locator('#quiz-scope').waitFor();
  assert.match(await page.locator('#quiz-scope').inputValue(), /^3\./);
});

/** Answers the question on screen. The page shows real questions, so the right answer comes from the data. */
async function answer(page, right) {
  await page.locator('.options').waitFor();
  const values = await page.evaluate(async (correct) => {
    const [{ store }, { findQuestions }] = await Promise.all(['core/store.js', 'pages/quiz.js'].map((path) => import(new URL(`js/${path}`, document.baseURI))));
    const running = store.get().miniInProgress;
    const id = running.ids[running.index];
    const question = (await findQuestions([id])).found.get(id);
    return correct ? question.correct : question.options.map((o) => o.id).filter((o) => !question.correct.includes(o)).slice(0, question.correct.length);
  }, right);
  for (const value of values) await page.locator(`.options .choice:has(input[value="${value}"])`).click();
}

const miniMock = (name, options) => step(`mini-mock, ${name}: start, refresh, submit, report, history`, async () => {
  const page = await open(options);
  await go(page, '#/mock');
  await page.getByRole('link', { name: 'Open the mini-mock' }).click();
  await button(page, 'Start the mini-mock').waitFor();
  await look(page, `mini-start-${name}`);
  await button(page, 'Start the mini-mock').click();
  await page.locator('h2:focus', { hasText: 'Question 1 of 20' }).waitFor();
  assert.match(await page.locator('.time').innerText(), /^(28:00|27:5\d)$/);
  await answer(page, true);
  await button(page, 'Next').click();
  await page.reload();
  await page.locator('h2', { hasText: 'Question 2 of 20' }).waitFor();
  await go(page, '#/today');
  await page.getByText('Mini-mock is running').waitFor();
  await go(page, '#/mock/1');
  await page.getByRole('link', { name: 'Go back to it' }).waitFor();
  assert.equal(await button(page, 'Start the exam').count(), 0, 'only one clock at a time');
  await page.getByRole('link', { name: 'Go back to it' }).click();
  await page.locator('h2', { hasText: 'Question 2 of 20' }).waitFor();
  for (let n = 2; n <= 18; n += 1) { await answer(page, n > 5); await button(page, 'Next').click(); }
  await look(page, `mini-question-${name}`);
  await button(page, 'All questions').click();
  await button(page, 'Submit exam').click();
  await page.locator('.submit-box', { hasText: '2 questions have no answer' }).waitFor();
  await button(page, 'Submit now').click();
  await page.locator('.score', { hasText: '14 of 20 correct (70%)' }).waitFor();
  const progress = await saved(page);
  assert.deepEqual([progress.miniInProgress, progress.minis.length, progress.mocks.length, progress.attempts.length], [null, 1, 0, 20]);
  await page.locator('.explained > summary').first().click();
  await look(page, `mini-report-${name}`);
  await page.reload();
  await page.locator('.score', { hasText: '14 of 20' }).waitFor();
  await go(page, '#/progress');
  await page.getByText('Mini-mocks, oldest first').waitFor();
  await page.getByText('0 of 3 mocks taken.').first().waitFor();
  await go(page, '#/mistakes');
  await page.getByText('6 open').waitFor();
  await go(page, '#/mock/mini/123');
  await page.getByText('This report is not on this device').waitFor();
});

const miniTimeOut = () => step('mini-mock: the time runs out with the page open, and with the page closed', async () => {
  const page = await open();
  await go(page, '#/mock/mini');
  await button(page, 'Start the mini-mock').click();
  await answer(page, true);
  await page.clock.fastForward('28:30');
  await page.getByText('The time ran out').waitFor();
  await page.locator('.score', { hasText: '1 of 20' }).waitFor();
  await go(page, '#/mock/mini');
  await button(page, 'Start the mini-mock').click();
  await page.locator('.options').waitFor();
  await go(page, '#/learn');
  await page.clock.fastForward('26:00:00');
  await go(page, '#/today');
  await page.getByText('Mini-mock is over').waitFor();
  await page.getByRole('link', { name: 'See the report' }).click();
  await page.locator('.score', { hasText: '0 of 20' }).waitFor();
  await page.getByText('Your last mini-mocks, oldest first: 5%, 0%.').waitFor();
});

const pace = () => step('pace: a slow question is in the report of a full mock, also after a refresh', async () => {
  const page = await open();
  await go(page, '#/mock/1');
  await button(page, 'Start the exam').click();
  await page.clock.runFor(100_000);
  await page.reload(); // the first 100 seconds must survive this
  await page.locator('h2', { hasText: 'Question 1 of 65' }).waitFor();
  await page.clock.runFor(60_000);
  await page.locator('.options .choice').first().click();
  await button(page, 'Next').click();
  await page.clock.runFor(30_000);
  await button(page, 'All questions').click();
  await page.clock.runFor(200_000); // the list of questions is no question
  await page.getByRole('button', { name: 'Question 2, no answer' }).click();
  await page.clock.fastForward('10:00'); // a locked phone
  await page.clock.runFor(10_000);
  await button(page, 'All questions').click();
  const { times } = (await saved(page)).mockInProgress;
  const seconds = Object.values(times).map((ms) => Math.round(ms / 1000));
  assert.equal(seconds.length, 2);
  assert.ok(Math.abs(seconds[0] - 160) <= 3 && Math.abs(seconds[1] - 40) <= 3, `measured ${seconds}`);
  await button(page, 'Submit exam').click();
  await button(page, 'Submit now').click();
  await page.getByText('1 question took longer than 2:05 minutes').waitFor();
  await page.getByText('You never opened 63 questions').waitFor();
  await page.getByText('Slow (1)').click();
  assert.equal(await page.locator('.explained').count(), 1);
  assert.match(await page.locator('.explained > summary').innerText(), /^1\. \w+, 2:(39|4\d): /);
  await look(page, 'pace-report');
});

const upgrade = () => step('progress of the version before: a mock that runs goes on, and its report has no pace', async () => {
  const page = await open();
  await go(page, '#/mock/1');
  await button(page, 'Start the exam').click();
  await page.locator('.options .choice').first().click();
  await page.evaluate(() => {
    const { minis, miniInProgress, ...old } = JSON.parse(localStorage.getItem('aifc01.progress'));
    delete old.mockInProgress.times;
    addEventListener('pagehide', () => localStorage.setItem('aifc01.progress', JSON.stringify({ ...old, version: 5 })));
  });
  await page.reload();
  await page.locator('.options input:checked').waitFor();
  await page.clock.runFor(5000);
  await button(page, 'All questions').click();
  await button(page, 'Submit exam').click();
  await button(page, 'Submit now').click();
  await page.getByText('was not measured in this attempt').waitFor();
  const progress = await saved(page);
  assert.deepEqual([progress.version, progress.mocks.length, 'times' in progress.mocks[0], progress.minis.length], [6, 1, false, 0]);
});

const desktop = { viewport: { width: 1280, height: 850 }, hasTouch: false };
await Promise.all([pace(), upgrade(), miniMock('phone'), miniMock('desktop-dark', { ...desktop, colorScheme: 'dark' }), miniTimeOut(), progressPage('phone-light'), progressPage('phone-dark', { colorScheme: 'dark' }), progressPage('desktop-light', desktop), progressPage('desktop-dark', { ...desktop, colorScheme: 'dark' })]);

await browser.close();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(`Confidence browser test ${problems.length ? 'FAILED' : 'passed'}: ${problems.length} problems.`);
process.exitCode = problems.length ? 1 : 0;
