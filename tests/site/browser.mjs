// Every address of the site in a real browser: node tests/site/browser.mjs [phone-light ...]
// Phone and desktop, light and dark, with saved progress, and every folded part open. Looks for:
// console errors, sideways scrolling, small tap targets, weak contrast, controls without a name,
// repeated IDs, leaked values such as "undefined", dead links inside the site, and lost focus.
// Needs Playwright (ready in Claude cloud sessions), so it is not part of `npm test`.

import { createRequire } from 'node:module';
import { PAGES } from '../../site/js/core/pages.js';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { realFiles } from '../helpers.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = createSiteServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const browser = await chromium.launch();
const files = realFiles();
const problems = new Map(); // text -> places
const report = (text, where) => { if (!problems.has(text)) problems.set(text, []); problems.get(text).push(where); };

const tasks = files['syllabus.json'].domains.flatMap((domain) => domain.tasks);
const objectives = tasks.flatMap((task) => task.objectives.map(({ id }) => id));
const items = (name) => files[`${name}.json`].items.filter((item) => !item.retired).map(({ id }) => id);
const ROUTES = [
  ...PAGES.map(({ id }) => `#/${id}`),
  ...tasks.flatMap(({ id }) => [`#/learn/${id}`, `#/notes/${id}`, `#/quiz/${id}`]),
  ...objectives.map((id) => `#/learn/${id}`),
  ...items('services').map((id) => `#/services/${id}`), ...items('comparisons').map((id) => `#/compare/${id}`),
  ...items('labs').map((id) => `#/labs/${id}`), ...items('beyond').map((id) => `#/beyond/${id}`),
  ...items('cheatsheets').map((id) => `#/cheatsheets/${id}`), '#/cheatsheets/all',
  '#/mock/1', '#/mock/3', '#/mock/4', '#/mock/mini', '#/flashcards/weak', '#/search?q=bedrock', '#/search?q=zzzz',
];
const MODES = {
  'phone-light': { viewport: { width: 380, height: 780 }, hasTouch: true, colorScheme: 'light' },
  'phone-dark': { viewport: { width: 380, height: 780 }, hasTouch: true, colorScheme: 'dark' },
  'desktop-light': { viewport: { width: 1280, height: 850 }, colorScheme: 'light' },
  'desktop-dark': { viewport: { width: 1280, height: 850 }, colorScheme: 'dark' },
};

/** Saved progress with something for every page: lessons, mistakes, reviews, two mocks and a running one. */
async function seed(page) {
  await page.goto(`${home}#/today`);
  await page.locator('main h1').waitFor();
  await page.evaluate(async () => {
    const at = (path) => import(new URL(`js/${path}`, document.baseURI));
    const [{ store }, review, data, mock] = await Promise.all([at('core/store.js'), at('core/review.js'), at('core/data.js'), at('pages/mock.js')]);
    const [questions, one, two, three] = await Promise.all([data.loadQuestions('1.1'), data.loadMock(1), data.loadMock(2), data.loadMock(3)]);
    const day = (n) => new Date(Date.now() - n * 86_400_000);
    store.update((p) => {
      review.completeLesson(p, '1.1.1', day(12));
      review.completeLesson(p, '1.1.2', day(9));
      questions.items.forEach((question, i) => review.recordAnswer(p, {
        question, selected: i % 3 ? question.correct : [question.options.find((o) => !question.correct.includes(o.id)).id],
        confidence: i % 5 ? 'sure' : 'guess', source: 'practice',
      }, day(8 - (i % 8))));
      review.recordCard(p, 'F-1.1.1-01', 'again', day(3));
      p.notes['1.1'] = 'My own note.';
      for (const [n, file] of [[6, one], [3, two]]) {
        p.mockInProgress = mock.newAttempt(file, day(n));
        file.items.forEach((q, i) => { if (i % 4) p.mockInProgress.answers[q.id] = q.correct; });
        mock.submitAttempt(p, p.mockInProgress.startedAt, file.items, new Date(day(n).getTime() + 3_000_000));
      }
      p.mockInProgress = mock.newAttempt(three);
    });
  });
  await page.reload();
  await page.locator('main h1').waitFor();
}

/** Runs in the page. Returns [[what, element]]. */
function inspect(touch) {
  const found = [];
  const main = document.querySelector('main');
  const short = (el) => `<${el.tagName.toLowerCase()} class="${el.className?.baseVal ?? el.className}"> ${(el.innerText ?? '').trim().slice(0, 40)}`;
  const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (wide > 0) found.push([`scrolls sideways by ${wide} px`, '']);
  for (const pre of main.querySelectorAll('pre')) if (pre.scrollWidth > pre.clientWidth) found.push(['a diagram scrolls sideways', '']);

  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) found.push(['repeated id', id]);
  const leak = main.innerText.match(/\bundefined\b|\bNaN\b|\[object \w+\]|Invalid Date|(?<!\*)\*\*\w|^(null|false|true)$/m);
  if (leak) found.push(['leaked value', leak[0]]);
  const levels = [...document.querySelectorAll('main h1, main h2, main h3, main h4')].filter((el) => el.checkVisibility()).map((el) => Number(el.tagName[1]));
  if (levels.filter((n) => n === 1).length !== 1) found.push(['not exactly one h1', String(levels.filter((n) => n === 1).length)]);
  levels.forEach((n, i) => { if (i && n > levels[i - 1] + 1) found.push(['a heading level is skipped', `h${levels[i - 1]} to h${n}`]); });

  const rgba = (text) => { const [r, g, b, a = 1] = text.match(/[\d.]+/g).map(Number); return [r, g, b, a]; };
  const over = ([r, g, b, a], under) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const light = (rgb) => { const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const grounds = new Map();
  const ground = (el) => {
    if (!el) return [255, 255, 255];
    if (!grounds.has(el)) { const own = rgba(getComputedStyle(el).backgroundColor); grounds.set(el, own[3] === 1 ? own.slice(0, 3) : over(own, ground(el.parentElement))); }
    return grounds.get(el);
  };
  for (const el of document.body.querySelectorAll('*')) {
    if (![...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim()) || !el.checkVisibility() || el.closest('.visually-hidden, .skip-link, .toast, noscript, :disabled')) continue;
    const style = getComputedStyle(el);
    const back = ground(el);
    const [a, b] = [light(over(rgba(style.color), back)), light(back)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) found.push([`contrast ${ratio.toFixed(1)}`, short(el)]);
  }

  const name = (el) => (el.getAttribute('aria-label') || (el.labels && [...el.labels].map((l) => l.textContent).join('')) || el.textContent || el.title || '').trim();
  for (const el of document.querySelectorAll('a, button, input, select, textarea, summary')) {
    if (!el.checkVisibility()) continue;
    if (!name(el)) found.push(['a control has no name', el.outerHTML.slice(0, 90)]);
    if (!touch || el.closest('.skip-link, p, footer, .notice span') || (el.closest('li') && !el.matches('button, input, summary') && getComputedStyle(el).display === 'inline')) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 43.9 || box.height < 43.9) found.push([`tap target ${Math.round(box.width)} x ${Math.round(box.height)}`, short(el)]);
  }
  return found.map(([what, detail]) => `${what}${detail && `: ${detail}`}`);
}

const links = new Set();
async function check(page, where, touch) {
  await page.evaluate(() => { for (const el of document.querySelectorAll('main details')) el.open = true; });
  for (const text of await page.evaluate(inspect, touch)) report(text, where);
  for (const href of await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href')))) links.add(href);
}
async function open(page, hash) {
  await page.evaluate((value) => {
    document.querySelector('main').replaceChildren();
    if (location.hash === value) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = value;
  }, hash);
  await page.locator('main h1').waitFor({ timeout: 10_000 });
}

async function start(mode) {
  const context = await browser.newContext(MODES[mode]);
  const page = await context.newPage();
  let now = '';
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) report(`console: ${message.text()}`, now); });
  page.on('pageerror', (error) => report(error.message, now));
  await seed(page);
  return { context, page, touch: Boolean(MODES[mode].hasTouch), at: (text) => { now = `${text} (${mode})`; return now; } };
}

async function everyRoute(mode, routes) {
  const { context, page, touch, at } = await start(mode);
  for (const hash of routes) {
    const where = at(hash);
    try {
      await open(page, hash);
      if (await page.locator('.state-error').count()) report('error screen', where);
      await check(page, where, touch);
    } catch (error) { report(error.message.split('\n')[0], where); }
  }
  await context.close();
}

/** The states behind a button. */
async function states(mode) {
  const { context, page, touch, at } = await start(mode);
  page.setDefaultTimeout(5000);
  const button = (name) => page.locator('main').getByRole('button', { name, exact: true });
  const flows = {
    'quiz question and answer': async (look) => {
      await open(page, '#/quiz/2.1');
      await button('Start quiz').click();
      await look('question');
      await page.locator('.options .choice').first().click();
      for (const box of await page.locator('.options input[type=checkbox]:not(:checked)').all()) { if (/Choose/.test(await page.locator('.form-problem').innerText())) break; await box.check(); await button('Check answer').click(); }
      await page.locator('.choices-row').getByText('Unsure', { exact: true }).click();
      if (await button('Check answer').count()) await button('Check answer').click();
      await look('answer');
    },
    'flashcard': async (look) => {
      await open(page, '#/flashcards/1.2');
      await button('Start').click();
      await look('front');
      await button('Show answer').click();
      await look('back');
    },
    'memory': async (look) => {
      await open(page, '#/memory');
      await button('Start 10 clues').click();
      await button('Show the answer').click();
      await look('answer');
    },
    'settings': async (look) => {
      await open(page, '#/settings');
      await button('Reset progress').click();
      await look('reset');
    },
    'mock exam': async (look) => {
      await open(page, '#/mock/3');
      await look('question');
      await page.locator('.options .choice').first().click();
      await button('Flag for review').click();
      await button('All questions').click();
      await look('navigator');
      await button('Submit exam').click();
      await look('submit');
      await button('Submit now').click();
      await page.locator('.score').waitFor();
      await look('report');
    },
    ...(touch && {
      'menu': async (look) => {
        await open(page, '#/today');
        await page.getByRole('button', { name: 'Menu' }).click();
        await look('open');
      },
    }),
  };
  for (const [name, run] of Object.entries(flows)) {
    try { await run((state) => check(page, at(`${name}: ${state}`), touch)); } catch (error) { report(`${name} stopped: ${error.message.split('\n')[0]}`, mode); }
  }
  await context.close();
}

/** Tab forwards and back through each page: the focus must be visible, and not behind a bar. */
async function keyboard(mode, pages) {
  const { context, page, at } = await start(mode);
  for (const id of pages) {
    const where = at(`#/${id} keyboard`);
    await open(page, `#/${id}`);
    for (const [key, times] of [['Tab', 45], ['Shift+Tab', 25]]) {
      for (let i = 0; i < times; i += 1) {
        await page.keyboard.press(key);
        const lost = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body || !el.closest('main')) return null;
          const label = `<${el.tagName.toLowerCase()} class="${el.className}"> ${(el.innerText || el.name || el.id || '').slice(0, 40)}`;
          const [box] = el.getClientRects(); // the first line of a link that is broken over two
          const shown = getComputedStyle(el).outlineStyle !== 'none';
          if (!shown) return `no visible focus: ${label}`;
          const [x, y] = [box.left + Math.min(box.width / 2, 20), box.top + Math.min(box.height / 2, 20)];
          const top = document.elementFromPoint(x, y);
          return top && (el.contains(top) || top.contains(el)) ? null : `focus is hidden: ${label}`;
        });
        if (lost) report(`${key}: ${lost}`, where);
      }
    }
  }
  await context.close();
}

const modes = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(MODES);
const began = Date.now();
const half = (list, n) => list.filter((_, i) => i % 2 === n);
await Promise.all(modes.map((mode) => everyRoute(mode, ROUTES)));
await Promise.all([...modes.map(states), ...['phone-light', 'desktop-light'].filter((mode) => modes.includes(mode))
  .flatMap((mode) => [0, 1].map((n) => keyboard(mode, half(PAGES.map(({ id }) => id), n))))]);

// Links that lead to an address which was not opened above.
const known = new Set(ROUTES);
const rest = [...links].filter((href) => !known.has(href));
const { context, page, at } = await start('desktop-light');
for (const href of rest) {
  const where = at(href);
  try {
    await open(page, href);
    if (/Not found|not found|No such|no such/.test(await page.locator('main').innerText())) report('dead link inside the site', where);
  } catch (error) { report(error.message.split('\n')[0], where); }
}
await context.close();
await browser.close();
server.close();

for (const [text, places] of problems) console.error(`PROBLEM  ${text}\n         ${places.length} times, first at ${places[0]}`);
console.log(`Site browser test ${problems.size ? 'FAILED' : 'passed'}: ${ROUTES.length} addresses in ${modes.length} modes, ${links.size} different links inside the site, ${problems.size} problems, ${Math.round((Date.now() - began) / 1000)} s.`);
process.exitCode = problems.size ? 1 : 0;
