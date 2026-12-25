// First version: installs and does nothing else, so it can never serve old files.
// The EXTRAS-UI package adds offline use here (network first, then cache).
// deploy.yml replaces __BUILD_ID__ with the commit ID. Do not edit it by hand.
const BUILD_ID = '__BUILD_ID__';
const CACHE_NAME = `aifc01-${BUILD_ID}`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('aifc01-') && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
