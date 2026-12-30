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

const desktop = { viewport: { width: 1280, height: 850 }, hasTouch: false };
await Promise.all([progressPage('phone-light'), progressPage('phone-dark', { colorScheme: 'dark' }), progressPage('desktop-light', desktop), progressPage('desktop-dark', { ...desktop, colorScheme: 'dark' })]);

await browser.close();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(`Confidence browser test ${problems.length ? 'FAILED' : 'passed'}: ${problems.length} problems.`);
process.exitCode = problems.length ? 1 : 0;
