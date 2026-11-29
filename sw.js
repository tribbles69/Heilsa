/* Heilsa service worker, as Ironlog's: bump VERSION (r&d/tools/bump.cjs)
   whenever the app files change. A cached file is never refreshed in place;
   new files arrive with a new worker, which the app applies when nothing is
   open (js/main.js). version.json always comes from the network. */
const VERSION = 'heilsa-v2';

const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './css/heilsa.css',
  './js/main.js',   // the entry point. Every js/ file must be listed here: r&d/tools/check.cjs checks
  './js/body.js',
  './js/core.js',
  './js/db.js',
  './js/drive.js',
  './js/hub.js',
  './js/io.js',
  './js/kit.js',
  './js/media.js',
  './js/state.js',
  './js/ui.js',
  './js/vitals.js',
  './CHANGELOG.md',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(req).then(r => {
      if (r && r.ok && r.type === 'basic') cache.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (res) return res;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html') || await cache.match('./');
      if (shell) return shell;
    }
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  })());
});
