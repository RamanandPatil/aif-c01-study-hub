// Offline use. Online, every file comes from the network, so old content is never shown.
// The saved copy is used only when the network fails. It is written only by 'install', so it
// always holds one complete version: single newer files in it could break its other pages.
// deploy.yml replaces __BUILD_ID__ with the commit ID. Do not edit it by hand.
const BUILD_ID = '__BUILD_ID__';
const CACHE_NAME = `aifc01-${BUILD_ID}`;

/** With no answer after this time the connection is as good as dead, so use the saved copy. */
const NETWORK_TIMEOUT = 8_000;
/** A page loads files in several steps. After one timeout the next steps wait less, until an answer comes. */
const SILENT_TIMEOUT = 1_000;
let silent = false;

// Everything the site needs. './' is index.html. A test compares this list with the
// site folder: add a new file here, or it is missing offline.
const FILES = [
  './',
  'css/base.css',
  'css/pages/beyond.css',
  'css/pages/cheatsheets.css',
  'css/pages/compare.css',
  'css/pages/diagnostic.css',
  'css/pages/domain-tests.css',
  'css/pages/final48.css',
  'css/pages/flashcards.css',
  'css/pages/labs.css',
  'css/pages/learn.css',
  'css/pages/memory.css',
  'css/pages/mistakes.css',
  'css/pages/mock.css',
  'css/pages/notes.css',
  'css/pages/plan.css',
  'css/pages/progress.css',
  'css/pages/quiz.css',
  'css/pages/search.css',
  'css/pages/services.css',
  'css/pages/settings.css',
  'css/pages/today.css',
  'css/pages/updates.css',
  'data/beyond.json',
  'data/changelog.json',
  'data/cheatsheets.json',
  'data/comparisons.json',
  'data/diagnostic.json',
  'data/domain-tests/domain-1.json',
  'data/domain-tests/domain-2.json',
  'data/domain-tests/domain-3.json',
  'data/domain-tests/domain-4.json',
  'data/domain-tests/domain-5.json',
  'data/flashcards/1.1.json',
  'data/flashcards/1.2.json',
  'data/flashcards/1.3.json',
  'data/flashcards/2.1.json',
  'data/flashcards/2.2.json',
  'data/flashcards/2.3.json',
  'data/flashcards/3.1.json',
  'data/flashcards/3.2.json',
  'data/flashcards/3.3.json',
  'data/flashcards/3.4.json',
  'data/flashcards/4.1.json',
  'data/flashcards/4.2.json',
  'data/flashcards/5.1.json',
  'data/flashcards/5.2.json',
  'data/glossary.json',
  'data/labs.json',
  'data/lessons/1.1.json',
  'data/lessons/1.2.json',
  'data/lessons/1.3.json',
  'data/lessons/2.1.json',
  'data/lessons/2.2.json',
  'data/lessons/2.3.json',
  'data/lessons/3.1.json',
  'data/lessons/3.2.json',
  'data/lessons/3.3.json',
  'data/lessons/3.4.json',
  'data/lessons/4.1.json',
  'data/lessons/4.2.json',
  'data/lessons/5.1.json',
  'data/lessons/5.2.json',
  'data/mnemonics.json',
  'data/mocks/mock-1.json',
  'data/mocks/mock-2.json',
  'data/mocks/mock-3.json',
  'data/mocks/mock-4.json',
  'data/mocks/mock-5.json',
  'data/mocks/mock-6.json',
  'data/monitor-status.json',
  'data/pretests/pretest-1.json',
  'data/pretests/pretest-2.json',
  'data/questions/1.1.json',
  'data/questions/1.2.json',
  'data/questions/1.3.json',
  'data/questions/2.1.json',
  'data/questions/2.2.json',
  'data/questions/2.3.json',
  'data/questions/3.1.json',
  'data/questions/3.2.json',
  'data/questions/3.3.json',
  'data/questions/3.4.json',
  'data/questions/4.1.json',
  'data/questions/4.2.json',
  'data/questions/5.1.json',
  'data/questions/5.2.json',
  'data/review-flags.json',
  'data/services.json',
  'data/syllabus.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'js/core/app.js',
  'js/core/data.js',
  'js/core/dates.js',
  'js/core/ids.js',
  'js/core/insight.js',
  'js/core/keep.js',
  'js/core/merge.js',
  'js/core/official.js',
  'js/core/pages.js',
  'js/core/readiness.js',
  'js/core/references.js',
  'js/core/review.js',
  'js/core/router.js',
  'js/core/scoring.js',
  'js/core/store.js',
  'js/core/theme-init.js',
  'js/core/ui.js',
  'js/pages/beyond.js',
  'js/pages/cheatsheets.js',
  'js/pages/compare.js',
  'js/pages/diagnostic.js',
  'js/pages/domain-tests.js',
  'js/pages/final48.js',
  'js/pages/flashcards.js',
  'js/pages/labs.js',
  'js/pages/learn.js',
  'js/pages/memory.js',
  'js/pages/mistakes.js',
  'js/pages/mock.js',
  'js/pages/notes.js',
  'js/pages/plan.js',
  'js/pages/progress.js',
  'js/pages/quiz.js',
  'js/pages/search.js',
  'js/pages/services.js',
  'js/pages/settings.js',
  'js/pages/today.js',
  'js/pages/updates.js',
  'manifest.webmanifest',
];

// A new version is saved completely or not at all. When one file fails, the old version
// and its copy stay in use, and the browser tries again at the next visit.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('aifc01-') && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(networkFirst(event));
});

/** Tells the page if it got the saved copy, so that it can say so. */
async function tell(event, savedCopy) {
  const client = event.clientId && await self.clients.get(event.clientId);
  if (client) client.postMessage({ savedCopy });
}

async function networkFirst(event) {
  const { request } = event;
  // Routes are hashes, so every page of the site is index.html.
  const home = self.registration.scope;
  const [address] = request.url.split(/[?#]/);
  const key = address === home || address === `${home}index.html` ? home : request.url;
  const saved = async () => (await caches.open(CACHE_NAME)).match(key, { ignoreSearch: true });
  let timer;
  // Without a saved copy there is nothing better to do than wait, so this never ends.
  const tooSlow = new Promise((resolve) => {
    timer = setTimeout(async () => { const copy = await saved(); if (copy) { silent = true; tell(event, true); resolve(copy); } }, silent ? SILENT_TIMEOUT : NETWORK_TIMEOUT);
  });
  // 'no-cache' asks the server, because GitHub Pages lets browsers keep files for 10 minutes.
  const online = fetch(request, { cache: 'no-cache' }).then(async (response) => {
    silent = false;
    // A missing file must look missing. A server problem is like being offline.
    const copy = response.status >= 500 ? await saved() : null;
    tell(event, Boolean(copy));
    return copy ?? response;
  });
  // Avoid an unhandled rejection if `tooSlow` wins the race and `online` fails later.
  online.catch(() => {});
  try {
    return await Promise.race([online, tooSlow]);
  } catch (error) {
    const copy = await saved();
    if (copy) { tell(event, true); return copy; }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
