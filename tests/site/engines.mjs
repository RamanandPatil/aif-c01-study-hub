// The site in the engines of other browsers. No package is needed: this file talks to the driver
// that belongs to the browser (the WebDriver standard).
//
//   node tests/site/engines.mjs safari     real Safari, on a Mac (run `safaridriver --enable` once)
//   node tests/site/engines.mjs firefox    needs firefox and geckodriver
//   node tests/site/engines.mjs webkit     the engine of Safari on Linux: apt install webkit2gtk-driver
//
// Opens every address, answers a quiz, refreshes a running mock, moves a backup, and stops the
// server to test offline use. FIREFOX_BIN, DRIVER_BIN and SHOTS=<folder> are optional.

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { PAGES } from '../../site/js/core/pages.js';
import { BASE, createSiteServer } from '../../scripts/serve.mjs';
import { realFiles } from '../helpers.mjs';

const MINI = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const ENGINES = {
  safari: { bin: 'safaridriver', args: (port) => ['-p', port], capabilities: { browserName: 'safari' } },
  firefox: {
    bin: 'geckodriver', args: (port) => ['--port', port],
    capabilities: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], ...(process.env.FIREFOX_BIN && { binary: process.env.FIREFOX_BIN }) } },
  },
  webkit: {
    bin: 'WebKitWebDriver', args: (port) => [`--port=${port}`],
    capabilities: existsSync(MINI) ? { 'webkitgtk:browserOptions': { binary: MINI, args: ['--automation'] } } : {},
  },
};
const name = process.argv[2];
const engine = ENGINES[name];
if (!engine) { console.error(`Choose one of: ${Object.keys(ENGINES).join(', ')}`); process.exit(2); }

const problems = [];
const server = createSiteServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const home = `http://127.0.0.1:${server.address().port}${BASE}`;
const port = String(4500 + Math.floor(Math.random() * 400));
const driver = spawn(process.env.DRIVER_BIN ?? engine.bin, engine.args(port), { stdio: ['ignore', 'ignore', 'inherit'] });
driver.on('error', (error) => { console.error(`${engine.bin} did not start: ${error.message}`); process.exit(1); });

async function call(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
  const { value } = await response.json();
  if (value?.error) throw new Error(`${value.error}: ${value.message}`);
  return value;
}
for (let i = 0; i < 50; i += 1) { try { if ((await call('GET', '/status')).ready !== false) break; } catch { /* not up yet */ } await sleep(200); }
const { sessionId, capabilities } = await call('POST', '/session', { capabilities: { alwaysMatch: engine.capabilities } });
const at = (path) => `/session/${sessionId}${path}`;
await call('POST', at('/timeouts'), { script: 280_000, pageLoad: 30_000 });

const open = (url) => call('POST', at('/url'), { url });
/** Runs an async function in the page and returns its result. The helpers are `until`, `site` and `go`. */
async function run(fn, ...args) {
  const script = `
    const done = arguments[arguments.length - 1];
    const until = async (check, what) => { for (let i = 0; i < 400; i += 1) { const value = check(); if (value) return value; await new Promise((r) => setTimeout(r, 25)); } throw new Error('Timeout: ' + (what || check)); };
    const site = (path) => import(new URL('js/' + path, document.baseURI));
    const go = async (hash) => { const old = document.querySelector('main').firstElementChild; location.hash = hash; await until(() => document.querySelector('main').firstElementChild !== old && document.querySelector('main h1'), hash); };
    window.seen = window.seen || (() => { const list = []; addEventListener('error', (e) => list.push(e.message)); addEventListener('unhandledrejection', (e) => list.push(String(e.reason))); const old = console.error; console.error = (...a) => { list.push(a.map(String).join(' ')); old(...a); }; return list; })();
    (${fn})(...Array.from(arguments).slice(0, -1)).then((value) => done({ value }), (error) => done({ problem: String(error && error.message || error) }));`;
  const { value, problem } = await call('POST', at('/execute/async'), { script, args });
  if (problem) throw new Error(problem);
  return value;
}
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const shot = async (file) => { if (shots) await writeFile(`${shots}/${name}-${file}.png`, Buffer.from(await call('GET', at('/screenshot')), 'base64')); };
async function step(title, action) {
  try { const note = await action(); console.log(`ok    ${title}${note ? `: ${note}` : ''}`); } catch (error) { problems.push(`${title}: ${error.message}`); console.log(`FAIL  ${title}: ${error.message}`); }
}
const phone = () => call('POST', at('/window/rect'), { width: 400, height: 800 }).catch(() => {});

const files = realFiles();
const ids = (file) => files[`${file}.json`].items.filter((item) => !item.retired).map(({ id }) => id);
const tasks = files['syllabus.json'].domains.flatMap((domain) => domain.tasks);
const ROUTES = [
  ...PAGES.map(({ id }) => `#/${id}`), ...tasks.flatMap(({ id }) => [`#/learn/${id}`, `#/notes/${id}`]),
  ...tasks.flatMap((task) => task.objectives.map(({ id }) => `#/learn/${id}`)),
  ...['services', 'comparisons', 'labs', 'beyond', 'cheatsheets'].flatMap((file) => ids(file).map((id) => `#/${file === 'comparisons' ? 'compare' : file}/${id}`)),
  '#/cheatsheets/all', '#/mock/1', '#/search?q=bedrock',
];

try {
  console.log(`${capabilities.browserName} ${capabilities.browserVersion}`);
  await phone();
  await open(`${home}#/today`);
  await step(`${ROUTES.length} addresses`, async () => {
    const { found, slow } = await run(async (routes) => {
      const bad = [];
      const slow = [];
      await until(() => document.querySelector('main h1'));
      for (const route of routes) {
        try { if (location.hash !== route) await go(route); } catch (error) {
          // A page that opens at the second try is reported, but is no failure: many quick jumps can lose one event.
          const state = `${error.message} (address ${location.hash}, page: ${document.querySelector('main').innerText.slice(0, 40)})`;
          location.hash = '#/plan';
          await new Promise((r) => setTimeout(r, 1000));
          try { await go(route); slow.push(state); } catch { bad.push(state); continue; }
        }
        const main = document.querySelector('main');
        for (const part of main.querySelectorAll('details')) part.open = true;
        if (main.querySelector('.state-error')) bad.push(`${route}: error screen: ${main.innerText.slice(0, 120)}`);
        const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        if (wide > 0) bad.push(`${route}: scrolls sideways by ${wide} px`);
        if (/\bundefined\b|\[object |\bNaN\b|Invalid Date/.test(main.innerText)) bad.push(`${route}: leaked value`);
        const small = [...main.querySelectorAll('button, select, input:not([type=file]), a.button')].filter((el) => el.offsetParent && (el.getBoundingClientRect().height < 43.5 || el.getBoundingClientRect().width < 43.5));
        if (small.length) bad.push(`${route}: small target ${small[0].outerHTML.slice(0, 90)}`);
      }
      return { found: [...bad, ...window.seen], slow };
    }, ROUTES);
    if (found.length) throw new Error(`${found.length} problems\n  ${found.slice(0, 12).join('\n  ')}`);
    return slow.length ? `opened at the second try: ${slow.join('; ')}` : '';
  });
  await step('a quiz: answer, feedback, saved', () => run(async () => {
    await go('#/quiz/1.1');
    const main = document.querySelector('main');
    main.querySelector('[name=count][value="5"]').click();
    main.querySelector('form [type=submit]').click();
    for (let i = 0; i < 5; i += 1) {
      (await until(() => main.querySelector('[name=answer]'), 'options')).click();
      const boxes = [...main.querySelectorAll('[name=answer]')];
      const need = (await (await site('core/data.js')).loadQuestions('1.1')).items.find((q) => main.querySelector('.stem').textContent === q.stem.replace(/\*\*/g, ''));
      if (need) for (const box of boxes) if (box.checked !== need.correct.includes(box.value) && (box.type === 'checkbox' || !box.checked)) box.click();
      main.querySelector('[name=confidence][value=sure]').click();
      main.querySelector('form [type=submit]').click();
      await until(() => main.querySelector('.marked'), 'feedback');
      main.querySelector('form [type=submit]').click();
    }
    await until(() => main.querySelector('.result'), 'result');
    const { attempts } = JSON.parse(localStorage.getItem('aifc01.progress'));
    if (attempts.length !== 5) throw new Error(`${attempts.length} answers saved`);
    return main.querySelector('.score').innerText;
  }));
  await step('a mock starts and keeps an answer', () => run(async () => {
    await go('#/mock/1');
    const main = document.querySelector('main');
    [...main.querySelectorAll('button')].find((b) => /Start the exam/.test(b.textContent)).click();
    (await until(() => main.querySelector('[name=answer]'))).click();
  }));
  await call('POST', at('/refresh'), {});
  await step('the mock survives a refresh', () => run(async () => {
    await until(() => document.querySelector('main [name=answer]'));
    if (!document.querySelector('[name=answer]:checked')) throw new Error('the answer is gone');
    return document.querySelector('.time').textContent;
  }));
  await shot('mock');
  await step('backup out and in, theme, date fields', () => run(async () => {
    const { store } = await site('core/store.js');
    const text = store.exportText();
    store.reset();
    store.importText(text);
    if (store.get().attempts.length !== 5) throw new Error('the backup lost answers');
    store.update((p) => { p.mockInProgress = null; });
    location.hash = '#/settings';
    await until(() => document.getElementById('start-date'), 'Settings');
    // The page, not `store`: Firefox gives a test script its own copy of the module.
    document.querySelector('[name=theme][value=dark]').click();
    if (document.documentElement.dataset.theme !== 'dark') throw new Error('no dark theme');
    if (document.getElementById('start-date').type !== 'date') throw new Error('no date field');
  }));
  await shot('settings-dark');
  for (const [hash, file] of [['#/learn/1.1.1', 'lesson'], ['#/today', 'today'], ['#/compare', 'compare']]) {
    if (shots) { await run((to) => go(to), hash); await shot(file); }
  }
  await step('offline copy is saved', async () => {
    await open(`${home}?sw=1#/today`);
    return run(async () => {
      if (!navigator.serviceWorker) throw new Error('this browser session has no service worker');
      await navigator.serviceWorker.ready;
      await until(() => navigator.serviceWorker.controller, 'controller');
      return `${(await (await caches.open((await caches.keys())[0])).keys()).length} files`;
    });
  });
  await step('offline: an address that was never opened here', async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await open(`${home}?sw=1#/learn/5.2.3`);
    return run(async () => {
      await until(() => document.querySelector('main .lesson'), 'the lesson');
      await until(() => document.querySelector('#notices .notice'), 'the offline message');
      await go('#/mock/4');
      return document.querySelector('h1').textContent;
    });
  });
} catch (error) {
  problems.push(error.message);
} finally {
  await call('DELETE', at('')).catch(() => {});
  driver.kill();
  server.closeAllConnections();
  server.close();
}
console.log(problems.length ? `\n${problems.length} problems in ${name}.\n${problems.join('\n')}` : `\nNo problems in ${name}.`);
process.exit(problems.length ? 1 : 0);
