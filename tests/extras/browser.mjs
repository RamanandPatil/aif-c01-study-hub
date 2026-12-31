// The reference pages, printing and offline use in a real browser:
//   node tests/extras/browser.mjs [screenshot folder]
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { checkLargeText } from '../large-text.mjs';
import { PAGES } from '../../site/js/core/pages.js';
import { realFiles } from '../helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });

// The same site, but it can play a new deploy, a server problem or a dead connection.
const site = createSiteServer();
const changed = new Map(); // path -> (text) => text
const failing = new Set(); // paths that answer with an error
let mode = 'ok';
const server = createServer(async (request, response) => {
  if (mode === 'broken') { response.writeHead(503).end('Service unavailable'); return; }
  if (mode === 'silent') return;
  const path = new URL(request.url, 'http://x').pathname.slice(BASE.length);
  if (failing.has(path)) { response.writeHead(503).end(); return; }
  if (changed.has(path)) {
    const text = await readFile(new URL(`../../site/${path}`, import.meta.url), 'utf8');
    response.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'application/json', 'cache-control': 'max-age=600' }).end(changed.get(path)(text));
    return;
  }
  site.emit('request', request, response);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const browser = await chromium.launch();
const files = realFiles();
const problems = [];

async function open(options = {}, quiet = false) {
  const context = await browser.newContext({ viewport: { width: 380, height: 780 }, hasTouch: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  if (!quiet) page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => problems.push(error.message));
  return page;
}
const go = async (page, hash) => { await page.goto(`${home}${hash}`); await page.locator('main h1').waitFor(); };
const button = (page, name) => page.locator('main').getByRole('button', { name, exact: true });
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('aifc01.progress')));
/** root.append(false) puts the word 'false' on the page. */
const leaked = (page) => page.evaluate(() => {
  const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (/^(false|null|undefined|\[object .*\])$/.test(walker.currentNode.data.trim())) return walker.currentNode.data;
  return null;
});
async function look(page, name) {
  if (await leaked(page)) problems.push(`${name}: shows the text "${await leaked(page)}"`);
  const found = await page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: matchMedia('(pointer: coarse)').matches ? [...document.querySelectorAll('main button, main input, main select, main summary, main a:not(p a)')]
      .filter((el) => el.checkVisibility()).filter((el) => { const box = el.getBoundingClientRect(); return box.width < 44 || box.height < 43.9; })
      .map((el) => el.outerHTML.slice(0, 90)) : [],
  }));
  if (found.sideways > 0) problems.push(`${name}: scrolls sideways by ${found.sideways} px`);
  for (const html of found.small) problems.push(`${name}: small tap target ${html}`);
  await checkLargeText(page, name, problems);
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
}
const step = async (name, run) => { try { await run(); console.log(`ok   ${name}`); } catch (error) { problems.push(`${name}: ${error.message}`); console.log(`FAIL ${name}`); } };
const plain = (text) => text.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();

const steps = [];
const add = (name, run) => steps.push(step(name, run));

add('every detail page opens on a phone, and fits', async () => {
  const page = await open();
  const ids = ['services', 'comparisons', 'labs', 'beyond', 'cheatsheets'].flatMap((name) => files[`${name}.json`].items.map((item) => `#/${name === 'comparisons' ? 'compare' : name}/${item.id}`));
  await go(page, '#/today');
  for (const hash of ids) {
    await page.evaluate((value) => { document.querySelector('main').replaceChildren(); location.hash = value; }, hash);
    await page.locator('main h1').waitFor();
    assert.equal(await page.locator('.state').count(), 0, hash);
    assert.equal(await leaked(page), null, hash);
    const pictures = ['CMP-ai-services', 'S-bedrock', 'LAB-13', 'BX-lora-peft', 'CS-D1'];
    const name = pictures.find((id) => hash.endsWith(`/${id}`));
    if (name) await look(page, `detail-${name}`);
    else assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${hash} scrolls sideways`);
  }
  await page.context().close();
});

add('references: lessons, sections, notes, cards, clues and glossary link to AWS', async () => {
  const page = await open();
  const links = (selector) => page.locator(`${selector} a[target="_blank"]`);
  await go(page, '#/learn/1.1.1');
  const list = page.getByRole('region', { name: 'Official AWS references' });
  assert.match(await list.locator('a').first().getAttribute('href'), /ai-practitioner-01-domain1\.html$/);
  assert.equal(await list.locator('a').count(), files['lessons/1.1.json'].items[0].sourceUrls.length + 1);
  for (const name of ['terms', 'services']) await page.locator('summary', { hasText: `AWS references for these ${name}` }).click();
  assert.ok(await links('.lesson .sources').count() >= 4);
  await look(page, 'references-lesson');
  await go(page, '#/learn/1.3.6'); // some of its sources are not from AWS
  await page.getByText('Other sources, not from AWS').waitFor();
  await look(page, 'references-other');
  await go(page, '#/learn/2.1');
  assert.match(await links('main').first().getAttribute('href'), /domain2\.html$/);
  await look(page, 'references-task');
  await go(page, '#/learn');
  assert.equal(await links('main').count(), 5);
  await go(page, '#/notes/1.1');
  assert.equal(await page.locator('.note .sources').count(), 5);
  await page.locator('.note .sources summary').first().click();
  await look(page, 'references-notes');
  await go(page, '#/flashcards/1.1.1');
  await button(page, 'Start').click();
  assert.equal(await page.locator('.sources').count(), 0, 'nothing before the answer');
  await button(page, 'Show answer').click();
  await page.locator('.flashcard .sources summary').click();
  await look(page, 'references-card');
  await go(page, '#/memory');
  assert.ok(await page.locator('.mnemonic .sources').count() > 20);
  await button(page, 'Start 10 clues').click();
  await button(page, 'Show the answer').click();
  await page.locator('.clue-answer .sources summary').click();
  await look(page, 'references-clue');
  await go(page, '#/search');
  await page.locator('.letter > summary').nth(1).click();
  await page.locator('.letter[open] .sources summary').first().click();
  await look(page, 'references-glossary');
  await go(page, '#/search?q=overfitting');
  await page.locator('.found .sources summary').first().click();
  await look(page, 'references-search');
  await page.context().close();
});

add('references: a lesson opens without the glossary and the services list', async () => {
  const page = await open({}, true);
  await page.route(/data\/(glossary|services)\.json/, (route) => route.fulfill({ status: 503, body: '' }));
  await go(page, '#/learn/1.1.1');
  await page.getByRole('region', { name: 'Official AWS references' }).waitFor();
  assert.equal(await page.locator('.state-error').count(), 0);
  assert.equal(await page.locator('.lesson .sources').count(), 0);
  await page.context().close();
});

add('very large text fits on a phone', async () => {
  const page = await open();
  for (const hash of ['#/today', '#/learn', '#/progress', '#/compare', `#/compare/${files['comparisons.json'].items[0].id}`, '#/labs', '#/beyond', '#/final48', '#/search?q=bedrock']) {
    await go(page, hash);
    for (const size of [150, 175, 200]) {
      const found = await page.evaluate((percent) => {
        document.documentElement.style.fontSize = `${percent}%`;
        document.documentElement.style.setProperty('--font', '"DejaVu Sans", Verdana, sans-serif'); // the widest letters: phones have different fonts
        const [input, button] = ['#search-input', '#search-form button'].map((part) => document.querySelector(part).getBoundingClientRect());
        return { sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, search: Math.abs(input.height - button.height), bar: document.querySelector('.topbar').offsetHeight };
      }, size);
      if (found.sideways > 0) problems.push(`${hash} with ${size}% text: scrolls sideways by ${found.sideways} px`);
      if (found.search > 1 || found.bar > 58) problems.push(`${hash} with ${size}% text: the search box or the bar has the wrong height`);
    }
  }
});

add('compare: answer the questions of one set', async () => {
  const page = await open();
  await go(page, '#/compare/CMP-pricing-modes');
  await button(page, 'Answer 3 questions').click();
  const byStem = new Map(files['comparisons.json'].items.flatMap((set) => set.questions).map((q) => [plain(q.stem), q]));
  for (let i = 0; i < 3; i += 1) {
    const question = byStem.get(plain(await page.locator('.stem').innerText()));
    for (const option of question.options.filter((o) => question.correct.includes(o.id))) await page.locator('.options .choice').filter({ has: page.getByText(plain(option.text), { exact: true }) }).click();
    await page.locator('.choices-row').getByText('Sure', { exact: true }).click();
    await button(page, 'Check answer').click();
    await button(page, i === 2 ? 'See the result' : 'Next question').click();
  }
  await button(page, 'Back to the table').click();
  await page.locator('main', { hasText: '3 of 3 known' }).waitFor();
  assert.ok((await saved(page)).attempts.every((attempt) => attempt.source === 'compare'));
  await page.context().close();
});

add('compare: without active questions there is no button and no stray text', async () => {
  const page = await open({ serviceWorkers: 'block' });
  const file = structuredClone(files['comparisons.json']);
  for (const question of file.items.flatMap((set) => set.questions)) question.retired = true;
  await page.route('**/data/comparisons.json', (route) => route.fulfill({ json: file }));
  for (const hash of ['#/compare', `#/compare/${file.items[0].id}`]) {
    await go(page, hash);
    assert.equal(await leaked(page), null, hash);
    assert.equal(await page.locator('main button').count(), 0, hash);
  }
  await page.context().close();
});

add('services: search and category', async () => {
  const page = await open();
  await go(page, '#/services');
  await page.getByLabel('Find a service or a clue word').fill('speech');
  await page.locator('main', { hasText: `of ${files['services.json'].items.length} services.` }).waitFor();
  assert.match(await page.locator('.page-services .service strong').allInnerTexts().then((names) => names.join()), /Polly/);
  await page.getByLabel('Category').selectOption('Security');
  await page.getByLabel('Find a service or a clue word').fill('');
  assert.equal(await page.locator('.service').count(), 6);
  await page.locator('.service summary').first().click();
  await look(page, 'services-open');
  await page.context().close();
});

add('memory: a round with one miss', async () => {
  const page = await open();
  await go(page, '#/memory');
  await button(page, 'Start 10 clues').click();
  await button(page, 'Show the answer').click();
  await look(page, 'memory-answer');
  await button(page, 'I did not know it').click();
  for (let i = 0; i < 10; i += 1) { await button(page, 'Show the answer').click(); await button(page, 'I knew it').click(); }
  await page.locator('main', { hasText: 'You knew 9 of 10 at the first try.' }).waitFor();
  assert.equal((await saved(page)).sessions.memory.missed.length, 1);
  await page.context().close();
});

add('labs: the cost is above the steps, and the clean-up stays ticked', async () => {
  const page = await open();
  await go(page, '#/labs/LAB-13');
  assert.ok(await page.evaluate(() => document.querySelector('main .notice').getBoundingClientRect().top < document.querySelector('.steps').getBoundingClientRect().top));
  for (const box of await page.locator('.checklist input').all()) await box.check();
  await page.reload();
  await page.locator('.checklist').waitFor();
  assert.equal(await page.locator('.checklist input:not(:checked)').count(), 0);
  await go(page, '#/labs');
  await page.getByText('Cleaned up').waitFor();
  await page.context().close();
});

add('final 48 hours: weak cards and a checklist that saves', async () => {
  const page = await open();
  await go(page, '#/today');
  await page.evaluate(async () => {
    const { store } = await import('./js/core/store.js');
    const { recordCard } = await import('./js/core/review.js');
    store.update((p) => { recordCard(p, 'F-1.1.1-02', 'again'); });
  });
  await go(page, '#/final48');
  await page.locator('.explained > summary').click();
  await page.locator('.checklist input').first().check();
  await look(page, 'final48');
  await page.reload();
  await page.locator('.checklist').first().waitFor();
  assert.equal(await page.locator('.checklist input:checked').count(), 1);
  await page.context().close();
});

add('search finds lessons, services, glossary terms and cards', async () => {
  const page = await open();
  await go(page, '#/search?q=guardrails');
  for (const name of ['Lessons', 'Services', 'Glossary', 'Cards']) await page.getByRole('heading', { name: new RegExp(`^${name} \\(\\d+\\)`) }).waitFor();
  await look(page, 'search');
  await go(page, '#/search?q=zzzz');
  await page.getByText('Nothing found').waitFor();
  await page.context().close();
});

add('glossary: browse by letter without a search', async () => {
  const page = await open();
  await go(page, '#/search');
  await page.getByRole('heading', { name: `Glossary (${files['glossary.json'].items.length})` }).waitFor();
  await page.locator('.letter summary').first().click();
  await page.locator('.letter[open] dt').first().waitFor();
  await look(page, 'glossary');
  await page.context().close();
});

add('search still works when one file is broken', async () => {
  const page = await open({}, true);
  await page.route('**/glossary.json', (route) => route.fulfill({ status: 200, body: '{' }));
  await go(page, '#/search?q=bedrock');
  await page.getByText('may be incomplete').waitFor();
  await page.getByRole('heading', { name: /^Lessons/ }).waitFor();
  await page.context().close();
});

add('cheat sheets print on one A4 page each, also from the dark theme', async () => {
  const page = await open({ colorScheme: 'dark' });
  const pages = (pdf) => pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g).length;
  const print = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    return page.pdf({ preferCSSPageSize: true, printBackground: true, path: shots && join(shots, `${name}.pdf`) });
  };
  for (const { id } of files['cheatsheets.json'].items) {
    await go(page, `#/cheatsheets/${id}`);
    assert.equal(pages(await print(id)), 1, id);
  }
  await go(page, '#/cheatsheets/all');
  assert.equal(pages(await print('all')), 6);
  await page.context().close();
});

add('desktop: wide tables fit', async () => {
  const page = await open({ viewport: { width: 1280, height: 850 }, hasTouch: false, colorScheme: 'dark' });
  for (const id of ['CMP-ai-services', 'CMP-pricing-modes']) { await go(page, `#/compare/${id}`); await look(page, `desktop-${id}`); }
  await go(page, '#/cheatsheets/CS-ALL');
  await look(page, 'desktop-CS-ALL');
  await page.context().close();
});
await Promise.all(steps);

// These change the server, so they run one after the other.
const page = await open({}, true);
const cacheNames = () => page.evaluate(() => caches.keys());
const version = (id) => changed.set('sw.js', (text) => text.replace("'__BUILD_ID__'", `'${id}'`));
/** Waits until this version is active and controls the page. */
async function ready(id) {
  for (let i = 0; i < 100; i += 1) {
    const done = await page.evaluate(async (name) => {
      const registration = await navigator.serviceWorker.getRegistration();
      return Boolean(navigator.serviceWorker.controller) && registration?.active?.state === 'activated'
        && !registration.installing && !registration.waiting && (await caches.keys()).filter((key) => key.startsWith('aifc01-')).join() === name;
    }, `aifc01-${id}`);
    if (done) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`version ${id} is not active. Saved: ${await cacheNames()}`);
}

await step('offline after one visit: every page opens, also ones never opened before', async () => {
  version('v1');
  await page.goto(`${home}?sw=1#/today`);
  await ready('v1');
  await page.context().setOffline(true);
  for (const hash of ['today', 'learn/5.2.3', 'flashcards', 'quiz', 'services/S-bedrock', 'compare', 'cheatsheets/CS-D3', 'memory', 'labs', 'beyond', 'final48', 'progress', 'updates', 'search?q=bedrock']) {
    await page.goto(`${home}#/${hash}`);
    await page.reload();
    await page.locator('main h1').waitFor();
    assert.equal(await page.locator('.state-error').count(), 0, hash);
  }
  await page.context().setOffline(false);
});

await step('a data file opened in a tab does not replace the saved site', async () => {
  await page.goto(`${home}data/changelog.json`);
  await page.context().setOffline(true);
  await page.goto(`${home}#/today`);
  await page.locator('main h1').waitFor();
  await page.context().setOffline(false);
});

await step('online, changed content shows at once', async () => {
  changed.set('data/services.json', (text) => text.replace('"name": "Amazon Bedrock"', '"name": "Bedrock CHANGED"'));
  await page.goto(`${home}#/services/S-bedrock`);
  await page.reload();
  await page.getByRole('heading', { name: 'Bedrock CHANGED' }).waitFor();
});

await step('a server problem or a silent connection shows the saved copy', async () => {
  mode = 'broken';
  await page.reload();
  await page.getByRole('heading', { name: 'Amazon Bedrock', exact: true }).waitFor();
  mode = 'silent';
  await page.goto('about:blank');
  await page.goto(`${home}#/services/S-bedrock`, { waitUntil: 'commit', timeout: 20000 });
  await page.getByRole('heading', { name: 'Amazon Bedrock', exact: true }).waitFor({ timeout: 25000 });
  mode = 'ok';
  server.closeAllConnections(); // the browser would wait for its unanswered requests
});

await step('a new deploy that is not saved completely leaves the old copy whole', async () => {
  version('v2');
  failing.add('icons/icon-512.png');
  // The new version renames a function that the pages share.
  const renamed = ['js/core/ui.js', ...PAGES.map(({ id }) => `js/pages/${id}.js`)];
  for (const path of renamed) changed.set(path, (text) => text.replaceAll('pageHeader', 'newHeader'));
  await page.goto('about:blank');
  await page.goto(`${home}?sw=1#/today`);
  await page.locator('main h1').waitFor();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.state-error').count(), 0);
  assert.ok((await cacheNames()).includes('aifc01-v1'));
  await page.context().setOffline(true);
  for (const hash of ['today', 'updates', 'progress']) {
    const later = await page.context().newPage(); // a later visit, without the scripts in the memory of the first tab
    await later.goto(`${home}#/${hash}`);
    await later.locator('main h1').waitFor();
    assert.equal(await later.locator('.state-error').count(), 0, hash);
    await later.close();
  }
  await page.context().setOffline(false);
  failing.clear();
  for (const path of renamed) changed.delete(path);
});

await step('a new deploy replaces the old version, and leaves the copy of the CLF-C02 site alone', async () => {
  await page.evaluate(async () => { await (await caches.open('clfc02-test')).put('x', new Response('saved')); });
  version('v2');
  await page.goto(`${home}?sw=1#/today`);
  await ready('v2');
  assert.deepEqual((await cacheNames()).sort(), ['aifc01-v2', 'clfc02-test']);
});

await browser.close();
server.closeAllConnections();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(problems.length ? `FAILED: ${problems.length} problems` : 'All passed');
process.exitCode = problems.length ? 1 : 0;
