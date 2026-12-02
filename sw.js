'use strict';
// Bump this version, and the version in index.html, for every release.
const CACHE = 'compchemie-pwa-0.9.4';
const PREFIX = 'compchemie-pwa-';
const ROOT = self.registration.scope;
const SHELL = new URL('index.html', ROOT).href;
const ASSETS = ["index.html", "question-quality.js", "pyq.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "pyq-records.js", "pyq-images-01.js", "pyq-images-02.js", "pyq-images-03.js", "pyq-images-04.js", "pyq-images-05.js", "pyq-images-06.js", "pyq-images-07.js", "pyq-images-08.js", "pyq-images-09.js", "pyq-ui.js"].map(p => new URL(p, ROOT).href);
const ORGANIC = ["organic-data.js", "organic-images-01.js", "organic-images-02.js", "organic-images-03.js", "organic-images-04.js", "organic-images-05.js", "organic-images-06.js", "organic-images-07.js", "organic-images-08.js", "organic-images-09.js", "organic-images-10.js", "organic-images-11.js", "organic-images-12.js", "organic-images-13.js", "organic-images-14.js", "organic-images-15.js", "organic-images-16.js", "organic.html"].map(p => new URL(p, ROOT).href);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Force retrieval of the deployed release instead of the HTTP cache.
    await cache.addAll(ASSETS.map(url => new Request(url, {cache:'reload'}))); await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(ROOT)) return;
  // Only handle the app entrypoint and its bundled assets, never API requests.
  if (req.mode === 'navigate' && (url.pathname === new URL(ROOT).pathname || url.pathname === new URL(SHELL).pathname)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(SHELL)) || fetch(req))());
  } else if ((ORGANIC.includes(url.href) || (url.pathname.startsWith(new URL(ROOT).pathname) && /^(?:ncert\.html|physical\.html|physical-(?:catalog|\d{2}(?:-images-\d+)?)\.js|xtract-(?:catalog|\d{2}(?:-images-\d+)?)\.js)$/.test(url.pathname.slice(new URL(ROOT).pathname.length))))) {
    // Organic assets are large; cache each on first use instead of blocking installation.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (response.ok) { try { await cache.put(req, response.clone()); } catch (_) {} }
      return response;
    })());
  } else if (ASSETS.includes(url.href)) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(req)) || fetch(req))());
  }
});
