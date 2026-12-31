// A learner's first days on the site, in a real browser: node tests/engine/browser.mjs [screenshot folder]
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.
// The clock is moved by hand, so reviews of later days can be tested.

import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { realFiles } from '../helpers.mjs';
import { checkLargeText } from '../large-text.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const server = createSiteServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const browser = await chromium.launch();

const files = realFiles();
const all = [
  ...files['diagnostic.json'].items,
  ...files['domain-tests/domain-1.json'].items,
  ...Object.entries(files).filter(([path]) => path.startsWith('questions/')).flatMap(([, file]) => file.items),
  ...Object.entries(files).filter(([path]) => path.startsWith('lessons/')).flatMap(([, file]) => file.items.flatMap((lesson) => lesson.check)),
];
const plain = (text) => text.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
const byStem = new Map(all.map((question) => [plain(question.stem), question]));

const problems = [];
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 380, height: 780 }, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.clock.install({ time: new Date('2027-01-04T09:00:00') });
  return page;
}
const go = async (page, hash) => { await page.goto(`${home}${hash}`); await page.locator('main h1').waitFor(); };
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const link = (page, name) => page.locator('main').getByRole('link', { name });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aifc01.progress')));
let picture = 0;
/** Checks the layout at each stop, and keeps a picture. */
async function look(page, name) {
  const found = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('main button, main input, main select, main textarea, main summary, main a:not(p a, li a)')]
      .filter((el) => el.checkVisibility()).filter((el) => { const box = el.getBoundingClientRect(); return box.width < 44 || box.height < 43.9; })
      .map((el) => el.outerHTML.slice(0, 90)),
  }));
  if (found.sideways > 0) problems.push(`${name}: scrolls sideways by ${found.sideways} px`);
  for (const html of found.small) problems.push(`${name}: small tap target ${html}`);
  await checkLargeText(page, name, problems);
  picture += 1;
  if (shots) await page.screenshot({ path: join(shots, `${String(picture).padStart(2, '0')}-${name}.png`), fullPage: true });
}
/** Answers the question on screen. Returns it. */
async function answer(page, { right = true, confidence = 'Sure' } = {}) {
  const stem = plain(await page.locator('.stem').innerText());
  const question = byStem.get(stem);
  assert.ok(question, `unknown question: ${stem}`);
  const wrong = question.options.filter((option) => !question.correct.includes(option.id)).slice(0, question.correct.length);
  const picks = right ? question.options.filter((option) => question.correct.includes(option.id)) : wrong;
  for (const option of picks) await page.locator('.options .choice').filter({ has: page.getByText(plain(option.text), { exact: true }) }).click();
  await page.locator('.choices-row').getByText(confidence, { exact: true }).click();
  return question;
}
async function practice(page, plan) {
  for (const [i, how] of plan.entries()) {
    await answer(page, how);
    await button(page, 'Check answer').click();
    await page.locator('.marked').waitFor();
    if (i === 0 && how.look) await look(page, how.look);
    await button(page, i === plan.length - 1 ? 'See the result' : 'Next question').click();
  }
}
const step = async (name, run) => { try { await run(); console.log(`ok   ${name}`); } catch (error) { problems.push(`${name}: ${error.message}`); console.log(`FAIL ${name}`); } };

const page = await open();

await step('a new learner sees the diagnostic first, and can skip it', async () => {
  await go(page, '#/today');
  await link(page, 'Skip it and start with the first lesson').waitFor();
  await look(page, 'today-new');
  await link(page, 'Start today\'s session').click();
  await button(page, 'Start the diagnostic').click();
});

await step('the diagnostic survives a refresh, warns about blanks, and gives a score', async () => {
  await look(page, 'diagnostic-question');
  for (let i = 0; i < 6; i += 1) { await answer(page, { right: i % 2 === 0 }); await button(page, 'Next question').click(); }
  await page.locator('h2', { hasText: 'Question 7 of 20' }).waitFor();
  await page.reload();
  await button(page, 'Continue at question 7').click();
  await button(page, 'Back').click();
  assert.equal(await page.locator('.options input:checked').count() > 0, true, 'the earlier answer is still there');
  await button(page, 'Next question').click();
  for (let i = 6; i < 19; i += 1) { await answer(page); await button(page, 'Next question').click(); }
  await button(page, 'Finish').click();
  await page.locator('.form-problem', { hasText: '1 question has no answer (number 20)' }).waitFor();
  await button(page, 'Finish').click();
  await page.locator('.score', { hasText: '16 of 20' }).waitFor();
  await look(page, 'diagnostic-result');
  const progress = await saved(page);
  assert.equal(progress.attempts.length, 20);
  assert.equal(Object.keys(progress.mistakes).length, 4);
  assert.deepEqual(progress.reviews, {});
});

await step('the plan rebuilds when the date or the hours change, and warns', async () => {
  await link(page, 'See my study plan').click();
  const target = page.getByLabel('Target exam date');
  const start = page.getByLabel('Start date');
  assert.equal(await start.inputValue(), '2027-01-04', 'the default start is today');
  assert.equal(await page.getByLabel('Study hours per week').inputValue(), '3');
  await page.locator('.verdict', { hasText: 'This plan fits' }).waitFor();
  await look(page, 'plan-default');
  const before = await target.inputValue();
  await start.fill('2027-02-01');
  const moved = await target.inputValue();
  assert.ok(moved > before, 'the target moves with the start date before saving');
  await button(page, 'Save').click();
  await page.locator('.weeks h2', { hasText: 'Week 1' }).first().waitFor();
  assert.match(await page.locator('.weeks h2').first().innerText(), /Feb/);
  assert.equal((await saved(page)).settings.examDate, moved);
  await page.reload();
  await page.locator('.weeks').waitFor();
  assert.deepEqual([await start.inputValue(), await target.inputValue()], ['2027-02-01', moved]);
  await start.fill('2027-01-04');
  await page.getByText('Calculate the target date for me').click();
  await target.fill('2027-01-03');
  await page.getByText('Enter a start date, your weekly hours').waitFor(); // never an old plan next to a new date
  await button(page, 'Save').click();
  await page.locator('.form-problem', { hasText: 'after today' }).waitFor();
  await target.fill('2027-05-01');
  const hours = page.getByLabel('Study hours per week');
  const needed = await hours.inputValue();
  assert.ok(Number(needed) > 3, 'an earlier exam needs more hours');
  await page.locator('.verdict', { hasText: `With ${needed} hours a week` }).waitFor();
  await target.fill('2027-03-01');
  assert.ok(Number(await hours.inputValue()) > Number(needed));
  assert.equal((await saved(page)).plan.autoTarget, true, 'nothing is saved before Save');
  await look(page, 'plan-chosen-date');
  await hours.fill('5');
  const warning = page.locator('.goal .notice-warning');
  await warning.filter({ hasText: /about \d+ hours short.* of 69 lessons .*do not fit/ }).waitFor();
  const [, advised] = (await warning.innerText()).match(/Study ([\d.]+) hours a week/);
  assert.equal(await page.locator('.verdict').count(), 0);
  await look(page, 'plan-warning');
  await hours.fill(advised);
  assert.equal(await warning.count(), 0, 'the advice in the warning works');
  await target.fill('2027-05-01');
  await hours.fill('8');
  await button(page, 'Save').click();
  await page.locator('.verdict', { hasText: 'This plan fits' }).waitFor();
  assert.deepEqual((await saved(page)).plan, { startDate: '2027-01-04', autoTarget: false, entered: { hours: 8, date: '2027-05-01', keepHours: true } });
  await look(page, 'plan');
});

await step('the form always starts today, and says when that changes the saved plan', async () => {
  const later = await open();
  const start = later.getByLabel('Start date');
  const hours = later.getByLabel('Study hours per week');
  const target = later.getByLabel('Target exam date');
  const status = later.locator('.goal-status');
  const warning = later.locator('.goal .notice-warning');
  await go(later, '#/plan');
  assert.equal(await status.innerText(), 'Target: ' + await target.evaluate((el) => new Date(`${el.value}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) + '.');
  const first = await target.inputValue();
  await button(later, 'Save').click();
  await later.clock.setSystemTime(new Date('2027-01-24T09:00:00'));
  await later.reload();
  await later.locator('.weeks').waitFor();
  assert.equal(await start.inputValue(), '2027-01-24');
  assert.ok(await target.inputValue() > first, '20 days without study move the calculated target');
  assert.match(await status.innerText(), /Not saved yet\. Your saved target is/);
  assert.equal((await saved(later)).settings.examDate, first, 'nothing is saved before Save');
  await look(later, 'plan-target-moved');

  // My own date: the hours are filled in from today, and the warning is on Settings too.
  await later.getByText('Calculate the target date for me').click();
  await target.fill('2027-06-01');
  const needed = Number(await hours.inputValue());
  assert.match(await status.innerText(), new RegExp(`You need ${needed} hours a week from today to 1 June 2027`));
  await button(later, 'Save').click();
  await later.clock.setSystemTime(new Date('2027-03-24T09:00:00'));
  await go(later, '#/settings');
  await later.reload();
  await start.waitFor();
  assert.equal(await start.inputValue(), '2027-03-24');
  assert.ok(Number(await hours.inputValue()) > needed, 'less time left needs more hours');
  await hours.fill('3');
  await warning.filter({ hasText: 'lessons' }).waitFor();
  await look(later, 'settings-warning');
  await button(later, 'Save').click();
  await later.reload();
  await warning.waitFor();
  assert.equal(await hours.inputValue(), '3', 'hours that I chose stay, with the warning');

  // A date that has passed.
  await later.clock.setSystemTime(new Date('2027-06-02T09:00:00'));
  await go(later, '#/plan');
  await later.reload();
  await later.getByText('Your target date is today or in the past').waitFor();
  await later.context().close();
});

await step('switching the target calculation on and off keeps every value I entered', async () => {
  const early = await open();
  await early.clock.setSystemTime(new Date('2026-12-26T09:00:00'));
  for (const name of ['plan', 'settings']) {
    await go(early, '#/today');
    await early.evaluate(() => localStorage.clear());
    await go(early, `#/${name}`);
    await early.reload();
    const field = (label) => early.getByLabel(label);
    const [start, hours, target] = [field('Start date'), field('Study hours per week'), field('Target exam date')];
    const goal = async () => [await start.inputValue(), await hours.inputValue(), await target.inputValue()];
    const box = early.getByText('Calculate the target date for me');
    const first = await goal();
    assert.deepEqual(first, ['2026-12-26', '3', '2027-10-04'], 'the default: today, 3 hours');
    await box.click();
    assert.deepEqual(await goal(), first, 'nothing entered, nothing changed');
    await target.fill('2027-04-01');
    const own = await goal();
    assert.ok(Number(own[1]) > 3, 'the hours are calculated from the date');
    for (let i = 0; i < 2; i += 1) {
      await box.click();
      assert.deepEqual(await goal(), first);
      await box.click();
      assert.deepEqual(await goal(), own);
    }
    // Hours and a start that I type stay in both modes.
    await hours.fill('7.5');
    await start.fill('2027-01-10');
    assert.deepEqual(await goal(), ['2027-01-10', '7.5', '2027-04-01']);
    await box.click();
    const auto = await goal();
    assert.deepEqual(auto.slice(0, 2), ['2027-01-10', '7.5']);
    await box.click();
    assert.deepEqual(await goal(), ['2027-01-10', '7.5', '2027-04-01']);
    // Also after saving in the other mode and a reload.
    await box.click();
    await button(early, 'Save').click();
    await early.locator('.goal-status', { hasText: 'Saved.' }).waitFor();
    await early.reload();
    assert.deepEqual(await goal(), auto);
    await box.click();
    assert.deepEqual(await goal(), ['2027-01-10', '7.5', '2027-04-01']);
    // A new date asks for new hours.
    await target.fill('2027-03-01');
    assert.ok(Number(await hours.inputValue()) > 7.5);
  }
});

await step('a missed check shows another explanation and new questions; all 3 correct completes the lesson', async () => {
  await go(page, '#/learn/1.1.1');
  await look(page, 'lesson');
  await button(page, 'Start the check').click();
  await button(page, 'Check answer').click();
  await page.locator('.form-problem', { hasText: 'Choose an option.' }).waitFor();
  await practice(page, [{ right: false, look: 'check-wrong' }, {}, {}]);
  await page.getByText('Here is another way to see it').waitFor();
  await look(page, 'check-failed');
  assert.deepEqual((await saved(page)).lessons, {});
  await button(page, 'Try 3 new questions').click();
  await practice(page, [{}, {}, {}]);
  await page.locator('h2', { hasText: 'Lesson complete' }).waitFor();
  assert.ok((await saved(page)).lessons['1.1.1'].completedAt);
  await look(page, 'lesson-complete');
});

await step('the prompt buttons copy text', async () => {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await go(page, '#/learn/1.1.1');
  await button(page, 'Explain differently').click();
  assert.match(await clipboard(), /Explain this topic/);
  await button(page, 'Grade my explanation').click();
  await page.locator('#toast', { hasText: 'Write your explanation first' }).waitFor();
  await page.getByLabel('Your explanation').fill('Training makes a model.');
  await button(page, 'Grade my explanation').click();
  assert.match(await clipboard(), /Training makes a model\./);
});

await step('new cards: again repeats now, the keyboard works', async () => {
  await go(page, '#/today');
  await link(page, 'Continue: Review flashcards').click();
  await look(page, 'card-front');
  await button(page, 'Show answer').click();
  await look(page, 'card-back');
  const total = Number((await page.locator('.question-count').innerText()).match(/of (\d+)/)[1]);
  await page.keyboard.press('1');
  for (let i = 0; i < total; i += 1) { await page.keyboard.press('Space'); await page.locator('.back').waitFor(); await page.keyboard.press('3'); }
  await page.locator('h2', { hasText: 'All cards done' }).waitFor();
  await link(page, 'Continue today\'s session').click();
  await page.locator('.session').waitFor();
  await look(page, 'today-after-cards');
});

await step('20 new flashcards a day, also after a second session', async () => {
  const cards = await open();
  await go(cards, '#/settings');
  await cards.evaluate(async () => {
    const [{ store }, data] = await Promise.all([import('./js/core/store.js'), import('./js/core/data.js')]);
    const { objectives } = data.indexSyllabus(await data.loadSyllabus());
    store.update((p) => { for (const { id } of objectives.slice(0, 9)) p.lessons[id] = { completedAt: '2027-01-03T09:00:00.000Z' }; });
  });
  await go(cards, '#/today');
  await cards.getByText('0 due, 20 new').waitFor();
  await go(cards, '#/flashcards?session=today');
  for (let i = 0; i < 12; i += 1) { await cards.keyboard.press('Space'); await cards.locator('.back').waitFor(); await cards.keyboard.press('3'); }
  await go(cards, '#/today');
  await cards.getByText('0 due, 8 new').waitFor();
  await go(cards, '#/flashcards?session=today');
  for (let i = 0; i < 8; i += 1) { await cards.keyboard.press('Space'); await cards.locator('.back').waitFor(); await cards.keyboard.press('3'); }
  await cards.locator('h2', { hasText: 'All cards done' }).waitFor();
  await go(cards, '#/today');
  assert.match(await cards.locator('.session').innerText(), /Review flashcards\s+Done/);
  await go(cards, '#/flashcards');
  await button(cards, 'Start').click();
  await cards.getByText('You have seen 20 new cards today').waitFor();
  await look(cards, 'card-limit');
  await cards.context().close();
});

await step('Mistakes: a retest with a different question fixes a mistake', async () => {
  await go(page, '#/mistakes');
  await look(page, 'mistakes');
  const before = Object.entries((await saved(page)).mistakes).filter(([, mistake]) => !mistake.resolvedAt);
  const target = before.find(([, mistake]) => mistake.objectiveId.startsWith('1.1.'));
  const entry = page.locator('.explained', { hasText: `${target[1].objectiveId}:` }).first();
  await entry.locator('> summary').click();
  await look(page, 'mistake-open');
  const hasRetest = all.some((q) => q.id.startsWith('Q-') && q.objectiveIds[0] === target[1].objectiveId);
  await entry.getByRole('button', { name: 'Retest this' }).click();
  await practice(page, [{}]);
  await page.getByText(hasRetest ? '1 of 1 mistakes fixed.' : '0 of 1 mistakes fixed.').waitFor();
});

await step('the mixed quiz opens with the number of questions that the plan promises', async () => {
  for (const n of ['5', '10', '20', '30', '40']) {
    await go(page, `#/quiz/lessons?count=${n}`);
    assert.equal(await page.locator('input[name=count]:checked').inputValue(), n);
  }
});

await step('a practice quiz can be left and continued', async () => {
  await go(page, '#/quiz/1.1.1');
  await look(page, 'quiz-setup');
  await page.locator('.choices-row').getByText('5', { exact: true }).click();
  await button(page, 'Start quiz').click();
  await answer(page, { confidence: 'Guess' });
  await button(page, 'Check answer').click();
  await page.locator('.notice', { hasText: 'You guessed' }).waitFor();
  await look(page, 'quiz-marked');
  await page.reload();
  await page.getByText('You have an unfinished quiz').waitFor();
  await look(page, 'quiz-unfinished');
  await button(page, 'Continue the quiz').click();
  await page.locator('.marked').waitFor();
  await button(page, 'Next question').click();
  await practice(page, [{ right: false }, {}, {}, {}]);
  await page.locator('.score', { hasText: '4 of 5' }).waitFor();
  await page.getByText('1 of the correct answers was a guess').waitFor();
  assert.equal((await saved(page)).sessions.quiz, undefined);
  await look(page, 'quiz-result');
});

await step('the menu link of the open page starts the page again, and loses no answer', async () => {
  const menu = await open();
  const tap = async (name) => { await menu.locator('#menu-button').click(); await menu.locator('#menu').getByRole('link', { name, exact: true }).click(); };
  await go(menu, '#/diagnostic');
  await button(menu, 'Start the diagnostic').click();
  await answer(menu);
  await button(menu, 'Next question').click();
  await answer(menu);
  const before = (await saved(menu)).sessions.diagnostic;
  await menu.locator('#menu-button').click();
  await look(menu, 'menu-open');
  await menu.locator('#menu-button').click();
  await tap('Diagnostic');
  await button(menu, 'Continue at question 2').waitFor();
  await look(menu, 'diagnostic-unfinished');
  assert.equal(await menu.locator('#menu').isVisible(), false);
  assert.equal(await menu.evaluate(() => document.activeElement.tagName), 'H1');
  assert.deepEqual((await saved(menu)).sessions.diagnostic, before);
  await button(menu, 'Continue at question 2').click();
  assert.equal(await menu.locator('.options input:checked').count() > 0, true, 'an answer that was only chosen is still there');

  await go(menu, '#/quiz');
  await menu.locator('.choices-row').getByText('5', { exact: true }).click();
  await button(menu, 'Start quiz').click();
  await practice(menu, [{}, {}, {}, {}, {}]);
  await menu.locator('.score').waitFor();
  await tap('Quiz');
  await button(menu, 'Start quiz').waitFor();
  assert.equal(await menu.locator('.score').count(), 0);
  assert.equal((await saved(menu)).attempts.length, 5);
  await menu.context().close();
});

await step('exam mode gives no feedback until the end', async () => {
  await button(page, 'New quiz').click();
  await page.locator('.choices-row').getByText('5', { exact: true }).click();
  await page.getByText('Exam: at the end').click();
  await button(page, 'Start quiz').click();
  const count = (await saved(page)).attempts.length;
  for (let i = 0; i < 4; i += 1) { await answer(page); assert.equal(await page.locator('.marked').count(), 0); await button(page, 'Next question').click(); }
  assert.equal((await saved(page)).attempts.length, count);
  await answer(page);
  await button(page, 'Finish').click();
  await page.locator('.score', { hasText: '5 of 5' }).waitFor();
  assert.equal((await saved(page)).attempts.length, count + 5);
});

await step('notes are saved while typing', async () => {
  await go(page, '#/notes/1.1');
  await look(page, 'notes');
  await page.getByLabel('My notes').fill('Algorithm is the method.');
  await page.clock.runFor(1000);
  await page.getByText('Saved on this device.').waitFor();
  await page.getByLabel('My notes').fill('Algorithm is the method. Model is the result.');
  await page.evaluate(() => { location.hash = '#/notes'; });
  await page.locator('.badge', { hasText: 'My notes' }).waitFor();
  assert.equal((await saved(page)).notes['1.1'], 'Algorithm is the method. Model is the result.');
});

await step('the next day: recall first, then due cards', async () => {
  await page.clock.setSystemTime(new Date('2027-01-05T09:00:00'));
  await go(page, '#/today');
  await page.reload();
  await link(page, 'Recall older topics').waitFor();
  await look(page, 'today-next-day');
  await link(page, 'Start today\'s session').click();
  await practice(page, [{}, {}, {}, {}, {}]);
  await link(page, 'Continue today\'s session').click();
  await page.locator('.is-done', { hasText: 'Recall older topics' }).waitFor();
  // Due questions that the recall did not take come before the cards.
  await link(page, /Continue: Review (due questions|flashcards)/).waitFor();
});

await step('Anki export downloads a CSV', async () => {
  await go(page, '#/flashcards/1.1.1');
  await look(page, 'flashcards-setup');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download CSV').click()]);
  assert.equal(file.suggestedFilename(), 'aif-c01-cards-1.1.1.csv');
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\n');
  assert.equal(lines.length - 4, files['flashcards/1.1.json'].items.filter((card) => card.objectiveIds[0] === '1.1.1').length);
});

let backup;
await step('after 7 days without a backup there is a reminder; export downloads the file', async () => {
  await page.clock.setSystemTime(new Date('2027-01-12T09:00:00'));
  await go(page, '#/today');
  await page.reload();
  await page.locator('.notice-warning', { hasText: 'backup' }).waitFor();
  await go(page, '#/settings');
  await look(page, 'settings');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Export progress').click()]);
  assert.equal(file.suggestedFilename(), 'aif-c01-progress-2027-01-12.json');
  backup = await file.path();
});

await step('another browser imports the file; a bad file changes nothing; reset asks first', async () => {
  const laptop = await open({ viewport: { width: 1280, height: 850 }, colorScheme: 'dark', hasTouch: false });
  await go(laptop, '#/settings');
  const input = laptop.getByLabel('Import a backup file');
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"a":') });
  await laptop.locator('.form-problem', { hasText: 'Nothing was changed' }).waitFor();
  // An old backup of the CLF-C02 site has the same form, but other objectives and no name of the exam.
  const other = (lessons) => ({ name: 'clf-c02-progress.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 4, lessons })) });
  await input.setInputFiles(other({ '3.8.1': { completedAt: '2026-12-01T10:00:00.000Z' } }));
  await laptop.locator('.form-problem', { hasText: 'from another study site' }).waitFor();
  await input.setInputFiles(other({ '1.1.1': { completedAt: '2026-12-01T10:00:00.000Z' } }));
  await laptop.getByText('This file does not say which exam it is for').waitFor();
  await look(laptop, 'import-other');
  await input.setInputFiles(backup);
  await laptop.getByText('This file does not say which exam it is for').waitFor({ state: 'detached' });
  await laptop.getByText('Import this progress?').waitFor();
  await look(laptop, 'import-confirm');
  await button(laptop, 'Cancel').click();
  assert.equal(await saved(laptop), null);
  // Work on the laptop first: now the file can be combined with it.
  await laptop.evaluate(async () => {
    const { store } = await import('./js/core/store.js');
    const { completeLesson } = await import('./js/core/review.js');
    store.update((p) => { completeLesson(p, '5.2.3'); p.notes['5.2'] = 'from the laptop'; });
  });
  await input.setInputFiles(backup);
  await laptop.getByText('Combine the two, or replace').waitFor();
  await look(laptop, 'import-confirm');
  await button(laptop, 'Combine both').click();
  await laptop.locator('#toast', { hasText: 'Combined. This device now has' }).waitFor();
  const [both, phone] = [await saved(laptop), await saved(page)];
  assert.deepEqual(both.attempts, phone.attempts);
  assert.deepEqual(Object.keys(both.lessons).sort(), [...Object.keys(phone.lessons), '5.2.3'].sort());
  assert.equal(both.notes['5.2'], 'from the laptop');
  await input.setInputFiles(backup);
  await button(laptop, 'Replace it').click();
  await laptop.locator('#toast', { hasText: 'Progress imported' }).waitFor();
  assert.deepEqual(await saved(laptop), await saved(page));
  for (const name of ['today', 'learn', 'learn/1.1.1', 'plan', 'mistakes', 'quiz', 'flashcards', 'diagnostic', 'notes/1.1', 'settings']) {
    await go(laptop, `#/${name}`);
    await look(laptop, `desktop-dark-${name.replace(/[/.]/g, '-')}`);
  }
  await button(laptop, 'Reset progress').click();
  await look(laptop, 'reset-confirm');
  await button(laptop, 'Cancel').click();
  assert.notDeepEqual((await saved(laptop)).attempts, []);
  await button(laptop, 'Reset progress').click();
  await button(laptop, 'Delete everything').click();
  assert.deepEqual((await saved(laptop)).attempts, []);
});

await step('keyboard only: a question can be answered', async () => {
  const keys = await open();
  await go(keys, '#/quiz/1.1.1');
  await button(keys, 'Start quiz').focus();
  await keys.keyboard.press('Enter');
  await keys.locator('.options input').first().waitFor();
  await keys.keyboard.press('Tab');
  await keys.keyboard.press('Space');
  if (await keys.locator('.options input[type=checkbox]').count()) { await keys.keyboard.press('Tab'); await keys.keyboard.press('Space'); }
  for (let i = 0; i < 6 && !(await keys.evaluate(() => document.activeElement.name === 'confidence')); i += 1) await keys.keyboard.press('Tab');
  await keys.keyboard.press('Space');
  await keys.keyboard.press('Tab');
  await keys.keyboard.press('Enter');
  await keys.locator('.marked').waitFor();
});

await step('a domain test: Today suggests it, it survives a refresh, and the first try stays the score', async () => {
  const tester = await open();
  await go(tester, '#/today');
  const lessons = files['syllabus.json'].domains[0].tasks.flatMap((task) => task.objectives.map(({ id }) => id));
  await tester.evaluate(async (ids) => {
    const { store } = await import('./js/core/store.js');
    store.update((p) => { for (const id of ids) p.lessons[id] = { completedAt: new Date(Date.now() - 864e5).toISOString() }; });
  }, lessons);
  await tester.reload();
  await tester.locator('.session a', { hasText: 'Domain test D1' }).first().waitFor();
  await look(tester, 'today-domain-test');
  await go(tester, '#/domain-tests');
  await look(tester, 'domain-tests');
  await link(tester, 'Open test 1').click();
  await button(tester, 'Start the test').click();
  await look(tester, 'domain-test-question');
  const run = async (wrong) => {
    for (let i = 0; i < 20; i += 1) {
      await answer(tester, { right: i >= wrong });
      await button(tester, i === 19 ? 'Finish' : 'Next question').click();
      if (i === 4 && wrong) {
        await tester.reload();
        await button(tester, 'Continue at question 6').click();
      }
    }
  };
  await run(6);
  await tester.locator('.score', { hasText: '14 of 20' }).waitFor();
  await tester.getByText('Repeat the topics below first').waitFor();
  assert.ok(await tester.locator('.missed a').count() >= 4);
  await look(tester, 'domain-test-result');
  await go(tester, '#/domain-tests');
  await link(tester, 'Take test 1 again').click();
  await button(tester, 'Take it again').click();
  await run(0);
  await tester.getByText('Your first try was 14 of 20 (70%)').waitFor();
  await tester.getByText('Solid. You can go on').waitFor();
  await go(tester, '#/progress');
  await tester.locator('.domain-tests', { hasText: '14 of 20 (70%)' }).waitFor();
  await go(tester, '#/domain-tests');
  await tester.getByText('Last try: 20 of 20 (100%)').waitFor();
  await go(tester, '#/domain-tests/7');
  await tester.getByText('There is no test for this domain').waitFor();
  const now = await saved(tester);
  assert.deepEqual([now.sessions.domain1, now.reviews], [undefined, {}]);
});

await step('the plan opens a mixed quiz of 30 questions with 30 selected', async () => {
  const learner = await open();
  await go(learner, '#/quiz/lessons?count=30');
  assert.equal(await learner.locator('input[name=count]:checked').inputValue(), '30');
  await look(learner, 'quiz-30');
});

await step('Today names the exam guide of this site, also when AWS has a newer one', async () => {
  const reader = await open();
  await reader.route('**/data/monitor-status.json', (route) => route.fulfill({ json: { ...files['monitor-status.json'], guideVersion: '9.9' } }));
  await go(reader, '#/today');
  await reader.getByText(`This site follows exam guide ${files['syllabus.json'].guideVersion}.`).waitFor();
  assert.equal(await reader.getByText('9.9').count(), 0);
});

await step('missing content: lessons, quiz and one broken file on Today', async () => {
  const empty = await open();
  await go(empty, '#/learn/5.2.3');
  await empty.getByText(files['lessons/5.2.json'].items.some((item) => item.id === 'L-5.2.3') ? 'In one sentence' : 'This lesson is not written yet').first().waitFor();
  await go(empty, '#/learn/9.9.9');
  await empty.getByText('No such lesson').waitFor();
  await go(empty, '#/flashcards?session=today');
  await button(empty, 'Start').click();
  await empty.getByText('Nothing is due.').waitFor();
  await go(empty, '#/quiz?session=recall');
  await empty.getByText('No older topics yet').waitFor();
  const known = problems.length;
  await empty.route('**/data/diagnostic.json', (route) => route.fulfill({ status: 200, body: '{' }));
  await go(empty, '#/today');
  await empty.reload();
  await empty.locator('.notice-warning', { hasText: 'diagnostic.json is damaged' }).waitFor();
  await empty.locator('.sheet').waitFor();
  problems.length = known; // the broken file is meant to log an error
});

await browser.close();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(`ENGINE browser test ${problems.length ? 'FAILED' : 'passed'}: ${problems.length} problems, ${picture} screens.`);
process.exitCode = problems.length ? 1 : 0;
