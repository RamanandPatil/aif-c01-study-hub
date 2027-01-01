// Starts the site: menu, theme, search box, notices, then the router.

import { dayString } from './dates.js';
import { askToKeep, decidesQuietly } from './keep.js';
import { GROUPS, PAGES } from './pages.js';
import { navigate, parseHash, startRouter } from './router.js';
import { store } from './store.js';
import { h, notice } from './ui.js';

const byId = (id) => document.getElementById(id);
const main = byId('main');
const menu = byId('menu');
const menuButton = byId('menu-button');
const searchInput = byId('search-input');

// --- Menu ---
for (const group of GROUPS) {
  const headingId = `menu-${group.toLowerCase().replace(/\W+/g, '-')}`;
  menu.append(h('div', { class: 'menu-group' },
    h('h2', { id: headingId }, group),
    h('ul', { 'aria-labelledby': headingId },
      PAGES.filter((page) => page.group === group).map((page) =>
        h('li', {}, h('a', { href: `#/${page.id}`, 'data-page': page.id }, page.title))))));
}

function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  setMenu(open);
  if (open) (menu.querySelector('[aria-current]') ?? menu.querySelector('a')).focus();
});
menu.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('menu-open')) {
    setMenu(false);
    menuButton.focus();
  }
});
// The open menu covers the page on a phone, so close it when the keyboard moves on.
document.addEventListener('focusin', (event) => {
  if (document.body.classList.contains('menu-open') && !event.target.closest('#menu, .topbar')) setMenu(false);
});
document.addEventListener('click', (event) => {
  if (document.body.classList.contains('menu-open')
    && !event.target.closest('#menu, #menu-button')) setMenu(false);
});

// --- Skip link: '#main' would look like a route, so move the focus by hand ---
byId('skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
});

// --- Theme ---
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const saved = store.get().settings.theme;
  const theme = saved === 'light' || saved === 'dark' ? saved : systemDark.matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  byId('theme-label').textContent = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
}
byId('theme-button').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  store.update((progress) => { progress.settings.theme = next; });
});
systemDark.addEventListener('change', applyTheme);
store.subscribe(applyTheme);
applyTheme();

// --- Search box ---
byId('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const q = searchInput.value.trim();
  if (q) navigate('search', [], { q });
});

// --- Problems with saved progress are shown, never hidden ---
let shownProblem = null;
let problemNotice = null;
function showProblem() {
  if (store.problem === shownProblem) return;
  shownProblem = store.problem;
  problemNotice?.remove();
  problemNotice = shownProblem ? notice('warning', shownProblem) : null;
  if (problemNotice) byId('notices').append(problemNotice);
}
store.subscribe(showProblem);
showProblem();

// --- Ask the browser to keep the progress, as soon as there is some ---
let asked = false;
function keepProgress() {
  if (asked || !decidesQuietly() || !store.get().updatedAt) return;
  asked = true;
  askToKeep();
}
store.subscribe(keepProgress);
keepProgress();

// --- No connection: say that this is the saved copy ---
let savedCopy = false; // the service worker used its copy for the last file
let offlineNotice = null;
function showConnection() {
  const show = !navigator.onLine || savedCopy;
  if (show === Boolean(offlineNotice)) return;
  offlineNotice?.remove();
  offlineNotice = show ? notice('info', navigator.serviceWorker?.controller
    ? 'No connection to the site. You see the copy from your last visit, so new content can be missing. Your progress is saved as usual.'
    : 'You are offline, and this browser has no saved copy of the site. Pages that you did not open yet cannot load.') : null;
  if (offlineNotice) byId('notices').append(offlineNotice);
}
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (typeof data?.savedCopy === 'boolean') { savedCopy = data.savedCopy; showConnection(); checkAgain(); }
});
// The message can come from a request that failed just before the connection came back. So ask
// for a small file again, less and less often. The answer of the service worker is the next message.
let wait = 1_000;
let timer = 0;
function checkAgain() {
  if (!savedCopy) { clearTimeout(timer); timer = 0; wait = 1_000; return; }
  // One page load sends a message for each file. Only a new try makes the wait longer, not each message.
  if (!navigator.onLine || timer) return;
  timer = setTimeout(() => {
    timer = 0;
    wait = Math.min(wait * 2, 60_000);
    fetch('manifest.webmanifest').catch(() => {});
  }, wait);
}
window.addEventListener('offline', showConnection);
window.addEventListener('online', () => { savedCopy = false; showConnection(); checkAgain(); });
showConnection();

const router = startRouter({
  main,
  onChange({ page, query }) {
    setMenu(false); // also after the Back button
    for (const link of menu.querySelectorAll('a')) {
      if (link.dataset.page === page?.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    searchInput.value = page?.id === 'search' ? query.q ?? '' : '';
  },
});

// --- A link to the open page changes no address, so no page would load. Start the page again ---
for (const part of [menu, document.querySelector('.brand')]) {
  part.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link?.getAttribute('href') !== location.hash || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.refresh({ moveFocus: true });
  });
}

// --- A tab or Home Screen app can stay open for days ---
const HOUR = 3_600_000;
let shownDay = dayString();
let lastUpdateCheck = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (dayString() !== shownDay) {
    shownDay = dayString();
    // Only Today depends on the date alone. Another page may be in the middle of a quiz.
    if (parseHash(location.hash).id === 'today') router.refresh();
  }
  if (Date.now() - lastUpdateCheck > HOUR) {
    lastUpdateCheck = Date.now();
    navigator.serviceWorker?.getRegistration().then((registration) => registration?.update()).catch(() => {});
  }
});

/** The code of an open page stays old until a reload. The first service worker of a new visitor is no update. */
let hadWorker = Boolean(navigator.serviceWorker?.controller);
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (hadWorker && !byId('new-version')) {
    byId('notices').append(h('div', { id: 'new-version' }, notice('info', ['A new version of the site is ready. Your progress is saved. ',
      h('button', { type: 'button', class: 'button button-quiet', onclick: () => location.reload() }, 'Reload')])));
  }
  hadWorker = true;
});

// The service worker is off on localhost, so you never test old files.
// Add ?sw=1 to the address to test it locally.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!isLocal || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline mode is not available.', error));
}
