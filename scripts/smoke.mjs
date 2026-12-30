// npm run smoke. Opens every page in a real browser at 380 px and on desktop, in
// light and dark theme, and fails on console errors, sideways scrolling, small tap
// targets or an error screen. Also refreshes a page and breaks a data file.
//
// Needs Playwright, which this repo does not install (no third-party packages).
// It is ready in Claude cloud sessions. Screenshots: npm run smoke -- <folder>

import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PAGES } from '../site/js/core/pages.js';
import { BASE, createSiteServer } from './serve.mjs';

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is not installed here, so the browser check did NOT run.');
  process.exit(1);
}

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const server = createSiteServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const browser = await chromium.launch();
const problems = [];
let checks = 0;

for (const [size, viewport] of [['phone', { width: 380, height: 780 }], ['desktop', { width: 1280, height: 850 }]]) {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport, colorScheme, hasTouch: size === 'phone' });
    for (const { id, title } of PAGES) {
      const page = await context.newPage();
      const where = `${id} (${size}, ${colorScheme})`;
      page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`${where}: console: ${message.text()}`); });
      page.on('pageerror', (error) => problems.push(`${where}: ${error.message}`));
      page.on('response', (response) => { if (response.status() >= 400) problems.push(`${where}: ${response.status()} ${response.url()}`); });
      await page.goto(`${home}#/${id}`);
      await page.locator('main h1').waitFor();
      const found = await page.evaluate((touch) => ({
        heading: document.querySelector('main h1').textContent,
        error: Boolean(document.querySelector('.state-error')),
        theme: document.documentElement.dataset.theme,
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: touch ? [...document.querySelectorAll('button, input, select, textarea, a.button, nav a, main a:not(p a)')]
          .filter((el) => el.checkVisibility() && !el.closest('.skip-link'))
          .filter((el) => { const box = el.getBoundingClientRect(); return box.width < 44 || box.height < 44; })
          .map((el) => el.outerHTML.slice(0, 80)) : [],
      }), size === 'phone');
      if (found.heading !== title) problems.push(`${where}: the heading is "${found.heading}"`);
      if (found.error) problems.push(`${where}: shows an error screen`);
      if (found.theme !== colorScheme) problems.push(`${where}: theme is ${found.theme}`);
      if (found.sideways > 0) problems.push(`${where}: scrolls sideways by ${found.sideways} px`);
      for (const html of found.small) problems.push(`${where}: tap target under 44 px: ${html}`);
      if (shots) await page.screenshot({ path: join(shots, `${id}-${size}-${colorScheme}.png`), fullPage: true });
      checks += 1;
      await page.close();
    }
    await context.close();
  }
}

async function scenario(name, run) {
  const context = await browser.newContext({ viewport: { width: 380, height: 780 } });
  const page = await context.newPage();
  try { await run(page); } catch (error) { problems.push(`${name}: ${error.message.split('\n')[0]}`); }
  checks += 1;
  await context.close();
}
const expectText = (page, text) => page.locator('main', { hasText: text }).waitFor({ timeout: 5000 });

await scenario('refresh keeps the page', async (page) => {
  await page.goto(`${home}#/learn/1.1.1`);
  await expectText(page, 'task 1.1');
  await page.reload();
  await expectText(page, 'task 1.1');
});
await scenario('unknown page', async (page) => {
  await page.goto(`${home}#/nothing-here`);
  await expectText(page, 'Page not found');
});
for (const [name, reply, text] of [
  ['broken data file', { status: 200, body: '{ "items": [' }, 'is damaged'],
  ['data file with the wrong structure', { status: 200, body: '{}' }, 'is damaged'],
  ['missing data file', { status: 404, body: '' }, 'is missing'],
]) {
  await scenario(name, async (page) => {
    await page.route('**/data/services.json', (route) => route.fulfill(reply));
    await page.goto(`${home}#/services`);
    await expectText(page, text);
    if (shots) await page.screenshot({ path: join(shots, `error-${reply.status}.png`) });
    await page.unroute('**/data/services.json');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expectText(page, 'Services ready');
  });
}
await scenario('menu, theme and search', async (page) => {
  await page.goto(home);
  await page.getByRole('button', { name: 'Menu' }).click();
  if (shots) await page.screenshot({ path: join(shots, 'menu-phone.png') });
  await page.getByRole('link', { name: 'Flashcards' }).click();
  await expectText(page, 'Flashcards');
  if (await page.locator('#menu').isVisible()) throw new Error('the menu stayed open after choosing a page');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Switch to light theme' }).waitFor({ timeout: 5000 });
  await page.getByRole('searchbox').fill('bedrock');
  await page.getByRole('searchbox').press('Enter');
  await expectText(page, 'You searched for "bedrock"');
});

// Both study sites are on the same address, so they share one browser storage.
await scenario('the progress and the offline copy of the CLF-C02 site stay unchanged', async (page) => {
  const other = JSON.stringify({ version: 1, settings: { theme: 'dark' }, lessons: { '1.1.1': { completedAt: '2026-12-01T10:00:00.000Z' } } });
  await page.goto(home);
  await page.evaluate(async (text) => { localStorage.setItem('clfc02.progress', text); await (await caches.open('clfc02-test')).put('x', new Response('saved')); }, other);
  await page.goto(`${home}?sw=1#/learn/1.1.1`);
  // Not waitForFunction: it does not wait for an async function.
  await page.evaluate(async () => { const { active } = await navigator.serviceWorker.ready; if (active.state !== 'activated') await new Promise((done) => active.addEventListener('statechange', done)); });
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  const after = await page.evaluate(async () => ({
    other: localStorage.getItem('clfc02.progress'), own: Object.keys(localStorage).sort(),
    copy: await (await caches.match('x', { cacheName: 'clfc02-test' }))?.text(), caches: (await caches.keys()).length,
  }));
  if (after.other !== other || after.copy !== 'saved') throw new Error('data of the other site changed');
  if (after.own.join() !== 'aifc01.progress,clfc02.progress' || after.caches !== 2) throw new Error(`unexpected storage names: ${after.own}, ${after.caches} caches`);
});

await browser.close();
server.close();
for (const text of problems) console.error(`PROBLEM  ${text}`);
console.log(`Browser check ${problems.length ? 'FAILED' : 'passed'}: ${checks} checks, ${problems.length} problems.`);
process.exitCode = problems.length ? 1 : 0;
