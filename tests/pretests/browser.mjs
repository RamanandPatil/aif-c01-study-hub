// The free pretests and the official AWS tests in a real browser: node tests/pretests/browser.mjs [screenshot folder]
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.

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

const MODES = [['phone', {}], ['phone-dark', { colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 900 } }], ['desktop-dark', { viewport: { width: 1280, height: 900 }, colorScheme: 'dark' }]];
const NOTICE = /This is not an official AWS test\. It was built by the site owner/;

/** Finished mocks: [id, day, percent]. */
const withMocks = (page, mocks) => page.evaluate(async (list) => {
  const { store } = await import(new URL('js/core/store.js', document.baseURI));
  store.update((p) => {
    for (const [mockId, day, percent] of list) {
      const time = new Date(`2027-01-${day}T10:00:00`).toISOString();
      p.mocks.push({ mockId, startedAt: time, submittedAt: time, correct: Math.round(percent * 0.65), total: 65, percent, byDomain: {} });
    }
  });
}, mocks);

const pretest = ([name, options]) => step(`pretest, ${name}: disclaimer, start, refresh, submit, report`, async () => {
  const page = await open(options);
  await go(page, '#/mock');
  await page.getByText(NOTICE).waitFor();
  await look(page, `${name}-list`);
  await page.getByRole('link', { name: 'Open free pretest 1' }).click();
  await page.getByRole('heading', { level: 1, name: 'Free pretest 1' }).waitFor();
  await page.getByText(NOTICE).waitFor();
  await look(page, `${name}-start`);
  await button(page, 'Start the pretest').click();
  await page.getByText('Question 1 of 65').waitFor();
  await page.locator('.options input').first().check();
  await button(page, 'Next').click();
  await page.reload();
  await page.getByText('Question 2 of 65').waitFor();
  await go(page, '#/today');
  await page.getByText('Free pretest 1 is running').waitFor();
  await page.getByRole('link', { name: 'Go back to the exam' }).click();
  await button(page, 'All questions').click();
  await button(page, 'Submit exam').click();
  await button(page, 'Submit now').click();
  await page.getByRole('heading', { level: 1, name: 'Free pretest 1: report' }).waitFor();
  await page.getByText(NOTICE).waitFor();
  await page.getByText('A free pretest never counts towards readiness').waitFor();
  await look(page, `${name}-report`);
  await go(page, '#/progress');
  await page.locator('.history').getByText('does not count').waitFor();
  await page.locator('.official').getByText('of this site: ').waitFor();
  assert.equal(await page.locator('.gate-list > li', { hasText: '3 new full mocks' }).getByText('0 of 3 mocks taken').count(), 1);
  await page.context().close();
});

const official = ([name, options]) => step(`official tests, ${name}: enter, refuse, change, remove, and the tick`, async () => {
  const page = await open(options);
  await go(page, '#/today');
  await withMocks(page, [['mock-1', 11, 92], ['mock-2', 12, 94]]);
  await go(page, '#/progress/official');
  await page.waitForFunction(() => Math.abs(document.querySelector('.official').getBoundingClientRect().top) < 120);
  const row = (id) => page.locator(`[data-test="${id}"]`);
  const target = async () => { await go(page, '#/plan'); const value = await page.getByLabel('Target exam date').inputValue(); await go(page, '#/progress'); return value; };
  const before = await target();

  await row('questionSet').getByRole('button').click();
  await row('questionSet').locator('input').fill('21');
  await button(page, 'Save result').click();
  await row('questionSet').getByText('Enter a whole number from 0 to 20.').waitFor();
  await row('questionSet').locator('input').fill('15');
  await button(page, 'Save result').click();
  await row('questionSet').getByText('15 of 20 correct').waitFor();
  assert.ok(await target() < before, 'less work is left, so the calculated target is earlier');

  await row('pretest').getByRole('button').click();
  await row('pretest').locator('input').fill('70');
  await page.keyboard.press('Enter');
  await page.getByText('Your official pretest (70%) is much lower than your last mocks here (93% on average)').waitFor();

  await row('practiceExam').getByRole('button').click();
  await button(page, 'Save result').click();
  await row('practiceExam').getByText('Choose Passed or Not passed.').waitFor();
  await look(page, `${name}-form`, '.official');
  await row('practiceExam').getByText('Passed', { exact: true }).click();
  await button(page, 'Save result').click();
  assert.equal(await page.locator('input[name="outside"]').isChecked(), true, 'a passed practice exam ticks the check');
  await look(page, `${name}-results`, '.official');
  assert.deepEqual(Object.keys((await saved(page)).officialTests.results), ['questionSet', 'pretest', 'practiceExam']);
  await go(page, '#/plan');
  assert.equal(await page.getByText('on AWS Skill Builder').count(), 0, 'finished steps leave the plan');

  await go(page, '#/progress');
  for (const id of ['practiceExam', 'pretest']) {
    await row(id).getByRole('button').click();
    await button(page, 'Remove result').click();
    await row(id).getByRole('button', { name: /^Enter/ }).waitFor();
  }
  assert.equal(await page.locator('input[name="outside"]').isChecked(), false);
  await go(page, '#/plan');
  assert.equal(await page.getByText('(paid subscription)').count(), 2);
  await look(page, `${name}-plan`);

  await go(page, '#/progress');
  await page.getByText('I do not want a paid subscription').click();
  await look(page, `${name}-free`, '.official');
  await go(page, '#/plan');
  assert.equal(await page.getByText('(paid subscription)').count(), 0);
  await page.getByRole('link', { name: 'Free pretest 1 of this site' }).waitFor();
  await page.getByRole('link', { name: 'Free pretest 2 of this site' }).waitFor();
  await page.context().close();
});

const upgrade = () => step('progress of the version before is upgraded: nothing is lost', async () => {
  const page = await open();
  await go(page, '#/today');
  await withMocks(page, [['mock-1', 11, 92]]);
  const old = await saved(page);
  delete old.officialTests;
  await page.evaluate((text) => localStorage.setItem('aifc01.progress', text), JSON.stringify({ ...old, version: 6, outsideExamPassedAt: '2027-01-12T10:00:00.000Z' }));
  await page.reload();
  await go(page, '#/progress');
  await page.locator('.history').getByText('counts towards readiness').waitFor();
  assert.equal(await page.locator('input[name="outside"]').isChecked(), true);
  await page.getByText('I do not want a paid subscription').click();
  const now = await saved(page);
  assert.deepEqual([now.version, now.mocks.length, now.outsideExamPassedAt], [7, 1, '2027-01-12T10:00:00.000Z']);
});

await Promise.all([upgrade(), ...MODES.flatMap((mode) => [pretest(mode), official(mode)])]);
await browser.close();
server.close();
for (const problem of problems) console.log(`- ${problem}`);
console.log(problems.length ? `Pretests browser test FAILED: ${problems.length} problems.` : 'Pretests browser test passed: 0 problems.');
process.exitCode = problems.length ? 1 : 0;
