// A full mock in a real browser: node tests/exam/browser.mjs [screenshot folder]
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.
// The clock is moved by hand. The page gets test mocks instead of site/data/mocks.

import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { testMock } from './fixture.mjs';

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
  await context.route('**/data/mocks/mock-*.json', (route) => {
    const number = Number(route.request().url().match(/mock-(\d)/)[1]);
    return route.fulfill({ json: number === 4 ? { ...testMock(4, 10), complete: false } : testMock(number) });
  });
  const page = await context.newPage();
  watch(page);
  await page.clock.install({ time: new Date('2027-01-10T09:00:00') });
  return page;
}
function watch(page) {
  page.setDefaultTimeout(5000);
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => problems.push(error.message));
}
const go = async (page, hash) => { await page.goto(`${home}${hash}`); await page.locator('main h1').waitFor(); };
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aifc01.progress')));
let picture = 0;
async function look(page, name, fullPage = true) {
  const found = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('main button, main input, main select, main summary, main a:not(p a)')]
      .filter((el) => el.checkVisibility()).filter((el) => { const box = el.getBoundingClientRect(); return box.width < 44 || box.height < 43.9; })
      .map((el) => el.outerHTML.slice(0, 90)),
  }));
  if (found.sideways > 0) problems.push(`${name}: scrolls sideways by ${found.sideways} px`);
  for (const html of found.small) problems.push(`${name}: small tap target ${html}`);
  picture += 1;
  if (shots) await page.screenshot({ path: join(shots, `${String(picture).padStart(2, '0')}-${name}.png`), fullPage });
}
const mock = testMock(1);
/** Answers the question on screen. */
async function answer(page, right = true) {
  const number = Number((await page.locator('.question-count').innerText()).match(/\d+/)[0]);
  const question = mock.items[number - 1];
  const ids = right ? question.correct : question.options.map((o) => o.id).filter((id) => !question.correct.includes(id)).slice(0, question.correct.length);
  for (const id of ids) await page.locator('.options .choice').filter({ hasText: `Text ${id}` }).click();
}
const step = async (name, run) => { try { await run(); console.log(`ok   ${name}`); } catch (error) { problems.push(`${name}: ${error.message}`); console.log(`FAIL ${name}`); } };

/** One learner, from the first mock to the progress page. */
async function learner() {
  const page = await open();

  await step('the list shows what is ready, and a mock that is not ready cannot start', async () => {
    await go(page, '#/mock');
    await page.getByText('Not ready yet: 10 of 65').waitFor();
    await look(page, 'list');
    await go(page, '#/mock/4');
    await page.getByText('This mock is not ready yet').waitFor();
    assert.equal(await button(page, 'Start the exam').count(), 0);
    await go(page, '#/mock/7');
    await page.getByText('There is no such mock').waitFor();
  });

  await step('start, answer, change an answer, flag, and move with the navigator', async () => {
    await go(page, '#/mock/1');
    await look(page, 'start');
    await button(page, 'Start the exam').click();
    assert.match(await page.locator('.time').innerText(), /^(90:00|89:5\d)$/);
    assert.doesNotMatch(await page.locator('main').innerText(), /D1|1\.1\.1|Reason a|Correct/, 'no domain and no feedback during the exam');
    await answer(page, false);
    await answer(page, true); // changed
    await button(page, 'Flag for review').click();
    await button(page, 'Next').click();
    for (let i = 0; i < 3; i += 1) { await answer(page); await button(page, 'Next').click(); }
    await page.locator('.options .choice').filter({ hasText: 'Text a' }).click(); // question 5 needs two
    await page.getByText('1 of 2 chosen').waitFor();
    await look(page, 'question', false);
    await button(page, 'All questions').click();
    await page.getByRole('button', { name: 'Question 1, answered, flagged' }).waitFor();
    await page.getByRole('button', { name: 'Question 5, not finished' }).waitFor();
    assert.equal(await button(page, 'All questions').isVisible(), false);
  await look(page, 'navigator');
    await page.getByRole('button', { name: 'Question 5, not finished' }).click();
    await page.locator('.options .choice').filter({ hasText: 'Text c' }).click();
    await page.getByText('5 of 65 answered').waitFor();
  });

  await step('a refresh keeps the place, the answers, the option order and the clock', async () => {
    const order = await page.locator('.options .choice').allInnerTexts();
    await page.clock.fastForward('10:00');
    await page.reload();
    await page.locator('h2', { hasText: 'Question 5 of 65' }).waitFor();
    assert.deepEqual(await page.locator('.options .choice').allInnerTexts(), order);
    assert.equal(await page.locator('.options input:checked').count(), 2);
    assert.match(await page.locator('.time').innerText(), /^(80:00|79:)/);
    await go(page, '#/learn');
    await page.clock.fastForward('05:00');
    await go(page, '#/mock');
    await page.getByText('Mock exam 1 is running').waitFor();
    await page.getByRole('link', { name: 'Go back to it' }).click();
    await page.locator('h2', { hasText: 'Question 5 of 65' }).waitFor();
    assert.match(await page.locator('.time').innerText(), /^(75:00|74:)/);
  });

  await step('keyboard only: choose, move on, and open the navigator', async () => {
    await button(page, 'Next').click();
    await page.locator('.options input').first().focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('.options input').nth(1).isChecked(), true);
    await page.keyboard.press('Enter');
    await page.locator('h2:focus', { hasText: 'Question 7 of 65' }).waitFor();
    await button(page, 'Back').click();
    await answer(page);
    await button(page, 'Next').click();
  });

  await step('submit asks first, then the report explains every question', async () => {
    for (let n = 7; n <= 60; n += 1) { await answer(page, n > 12); await button(page, 'Next').click(); }
    for (let n = 61; n < 65; n += 1) await button(page, 'Next').click();
    await button(page, 'Review and submit').click();
    await button(page, 'Submit exam').click();
    await page.locator('.submit-box', { hasText: '5 questions have no answer' }).waitFor();
    await look(page, 'submit');
    await button(page, 'Keep working').click();
    await button(page, 'Submit exam').click();
    await button(page, 'Submit now').click();
    await page.locator('.score', { hasText: '54 of 65 correct (83%)' }).waitFor();
    assert.equal((await saved(page)).mockInProgress, null);
    assert.equal(await page.locator('.explained').count(), 11);
    await page.locator('.explained').first().locator('summary').click();
    await page.getByText('Your answer').first().waitFor();
    await page.locator('.pattern', { hasText: '5 I gave no answer' }).waitFor();
    await page.locator('.explained').first().getByText('I misread the question').click();
    await page.locator('.pattern', { hasText: 'I misread the question' }).waitFor();
    assert.equal(await page.locator('.actions li').count(), 3);
    await look(page, 'report');
    await page.locator('.choices-row').first().getByText('All (65)').click();
    assert.equal(await page.locator('.explained').count(), 65);
    await page.reload();
    await page.locator('.explained').first().locator('summary').click();
    assert.equal(await page.locator('.explained').first().getByLabel('I misread the question').isChecked(), true, 'the reason is saved');
    await page.goBack().catch(() => {});
  });

  await step('mistakes of the mock are on the Mistakes page', async () => {
    await go(page, '#/mistakes');
    await page.getByText('11 open').waitFor();
  });

  await step('time out while the exam is open', async () => {
    await go(page, '#/mock/2');
    await button(page, 'Start the exam').click();
    await page.locator('.options .choice').filter({ hasText: 'Text a' }).click();
    await page.clock.fastForward('01:26:00');
    await page.locator('.time.low').waitFor();
    await look(page, 'low-time', false);
    await page.clock.fastForward('05:00');
    await page.getByText('The time ran out').waitFor();
    await page.locator('.score', { hasText: '1 of 65' }).waitFor();
  });

  await step('time out while the page is closed: the attempt ends at 90 minutes', async () => {
    await go(page, '#/mock/3');
    await button(page, 'Start the exam').click();
    await page.locator('.options .choice').filter({ hasText: 'Text a' }).click();
    await go(page, '#/today');
    await page.clock.fastForward('26:00:00');
    await go(page, '#/progress');
    await page.locator('.history li').nth(2).waitFor();
    const last = (await saved(page)).mocks.at(-1);
    assert.equal(Date.parse(last.submittedAt) - Date.parse(last.startedAt), 90 * 60_000);
  });

  await step('links in the list are named after the text on them, so voice control finds them', async () => {
    await go(page, '#/mock');
    await page.getByRole('link', { name: 'Repeat mock exam 1' }).waitFor();
    await page.getByRole('link', { name: 'Last report of mock exam 1' }).waitFor();
    await page.getByRole('link', { name: 'Open mock exam 5' }).waitFor();
  });

  await step('two tabs: a submit in one closes the exam in the other', async () => {
    await go(page, '#/mock/1');
    await page.getByText('A repeat does not count').waitFor();
    await button(page, 'Repeat mock exam 1').click();
    const other = await page.context().newPage();
    watch(other);
    await other.clock.install({ time: await page.evaluate(() => Date.now()) });
    await go(other, '#/mock/1');
    await button(other, 'All questions').click();
    await button(other, 'Submit exam').click();
    await button(other, 'Submit now').click();
    await other.locator('.score').waitFor();
    await page.locator('.score').waitFor();
    assert.equal((await saved(page)).mocks.length, 4);
    await other.close();
  });

  await step('progress: gate, outside exam, history, charts and map', async () => {
    await go(page, '#/progress');
    await page.locator('h2', { hasText: 'Not ready to book yet' }).waitFor();
    assert.equal(await page.locator('.gate-list > li').count(), 6);
    const box = page.getByLabel('I passed one');
    await box.check();
    await page.getByText('Ticked.').waitFor();
    assert.ok((await saved(page)).outsideExamPassedAt);
    assert.equal(await page.locator('.column').count(), 4);
    assert.equal(await page.locator('.column.hollow').count(), 1);
    await look(page, 'progress');
    await page.getByRole('link', { name: /Open the report of Mock exam 1/ }).last().click();
    await page.locator('.score', { hasText: '54 of 65' }).waitFor();
  });
}

const damagedPlace = () => step('a running exam with a damaged place still opens', async () => {
  const page = await open();
  await go(page, '#/mock/1');
  await button(page, 'Start the exam').click();
  await page.evaluate(async () => { (await import('./js/core/store.js')).store.update((p) => { p.mockInProgress.index = 1.5; }); });
  await page.reload();
  await page.locator('h2', { hasText: 'Question 2 of 65' }).waitFor();
});

const darkTheme = ([size, viewport]) =>
  step(`dark theme, ${size}: ready to book, and an exam change to read`, async () => {
    const dark = await open({ colorScheme: 'dark', viewport });
    await dark.context().route('**/data/changelog.json', (route) => route.fulfill({ json: { schemaVersion: 1, entries: [{
      id: 'CHG-2027-01-05-01', date: '2027-01-05', kind: 'exam', level: 'high', title: 'Guide 1.3', summary: 'A test change.', objectiveIds: [],
      sourceUrl: 'https://docs.aws.amazon.com/', issueUrl: null, effectiveDate: '2027-02-05' }] } }));
    await go(dark, '#/today');
    await dark.evaluate(async () => {
      const [{ store }, data] = await Promise.all([import('./js/core/store.js'), import('./js/core/data.js')]);
      const { objectives } = data.indexSyllabus(await data.loadSyllabus());
      const day = (n) => new Date(Date.UTC(2026, 11, n, 8)).toISOString();
      store.update((p) => {
        p.studyDays = ['2027-01-08', '2027-01-09', '2027-01-10'];
        p.outsideExamPassedAt = day(30);
        objectives.forEach(({ id }, i) => {
          p.lessons[id] = { completedAt: day(1) };
          for (let n = 0; n < (i % 3 ? 5 : 2); n += 1) p.attempts.push({ itemId: `Q-${id}-0${n + 1}`, objectiveId: id, source: 'practice', correct: true, confidence: 'sure', at: day(10 + n * 4) });
        });
        [92.3, 95.3, 100].forEach((percent, i) => p.mocks.push({
          mockId: `mock-${i + 1}`, startedAt: day(20 + i), submittedAt: new Date(Date.parse(day(20 + i)) + 4_000_000).toISOString(), total: 65, correct: 60, percent,
          byDomain: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { correct: 9, total: 10, percent: 90 }])), answers: {},
        }));
      });
    });
    await go(dark, '#/progress');
    await dark.getByText('1 check is still open').waitFor();
    await look(dark, `progress-dark-${size}-change`);
    await button(dark, 'I have read this').click();
    await dark.locator('h2:focus', { hasText: 'Ready to book' }).waitFor();
    await look(dark, `progress-dark-${size}-ready`);
    await go(dark, '#/mock/2');
    await button(dark, 'Repeat mock exam 2').click();
    await dark.locator('.options .choice').first().click();
    await look(dark, `question-dark-${size}`, false);
    await button(dark, 'All questions').click();
    await look(dark, `navigator-dark-${size}`, false);
    await button(dark, 'Submit exam').click();
    await button(dark, 'Submit now').click();
    await dark.locator('.score').waitFor();
    await look(dark, `report-dark-${size}`, false);
  });

// Independent browser contexts, so they run at the same time.
await Promise.all([learner(), damagedPlace(), ...[['phone', { width: 380, height: 780 }], ['desktop', { width: 1280, height: 850 }]].map(darkTheme)]);

await browser.close();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(`Exam browser test ${problems.length ? 'FAILED' : 'passed'}: ${problems.length} problems.`);
process.exitCode = problems.length ? 1 : 0;
