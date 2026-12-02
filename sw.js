/* Rasoi service worker: installable PWA + offline reading.
   - App shell (CSS, JS, fonts, icons, list/planner/pantry, offline page, recipe data) is precached.
   - Pages: network first; every recipe you open is kept (up to 80) so it opens offline later.
   - Assets: versioned URLs, cache first; offline falls back to any cached copy. Bootstrap CSS from jsDelivr is cached after the first load.
   - Never caches POSTs, the admin area, the review endpoint or responses marked no-store. */
'use strict';
var VERSION = 'rasoi-v2.0.1';
var SHELL = VERSION + '-shell', PAGES = VERSION + '-pages', MAX_PAGES = 80;
var SCOPE = new URL(self.registration ? self.registration.scope : './', self.location).pathname; // e.g. "/" or "/recipes/"
var PRECACHE = ['', 'offline.php', 'list.php', 'planner.php', 'pantry.php', 'api.php?v=recipes', 'manifest.webmanifest',
  'assets/css/app.css', 'assets/js/lang.js', 'assets/js/core.js', 'assets/js/app.js', 'assets/js/recipe.js', 'assets/js/list.js',
  'assets/js/cook.js', 'assets/js/catalogue.js', 'assets/js/pantry.js', 'assets/js/planner.js',
  'assets/fonts/eczar-latin.woff2', 'assets/fonts/hind-400.woff2', 'assets/fonts/hind-500.woff2', 'assets/fonts/hind-600.woff2',
  'assets/img/favicon.svg', 'assets/img/icon-192.png'].map(function (p) { return SCOPE + p; });

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(SHELL).then(function (c) {
    // Add one by one so a single failure (e.g. app not installed yet) doesn't block the worker.
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(VERSION) !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function cacheable(res) {
  return res && res.ok && res.type !== 'opaqueredirect' && !/no-store/.test(res.headers.get('Cache-Control') || '');
}
function trim(cacheName) {
  return caches.open(cacheName).then(function (c) {
    return c.keys().then(function (keys) { if (keys.length > MAX_PAGES) return c.delete(keys[0]).then(function () { return trim(cacheName); }); });
  });
}

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && (url.pathname.indexOf(SCOPE + 'admin/') === 0 || url.pathname === SCOPE + 'review.php' || url.pathname === SCOPE + 'install.php')) return;
  if (!sameOrigin && url.hostname !== 'cdn.jsdelivr.net') return;

  // Pages: network first, fall back to the copy saved when it was last opened, then the offline page.
  if (req.mode === 'navigate') {
    ev.respondWith(fetch(req).then(function (res) {
      if (cacheable(res)) {
        var copy = res.clone();
        caches.open(PAGES).then(function (c) { return c.put(req, copy); }).then(function () { return trim(PAGES); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: false }).then(function (hit) {
        return hit || caches.match(req, { ignoreSearch: true }) .then(function (h2) { return h2 || caches.match(SCOPE + 'offline.php'); });
      });
    }));
    return;
  }

  // Recipe data: network first so the pantry/planner see new recipes, cache when offline.
  if (sameOrigin && url.pathname === SCOPE + 'api.php') {
    ev.respondWith(fetch(req).then(function (res) {
      if (cacheable(res)) { var copy = res.clone(); caches.open(SHELL).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }

  // Static assets: URLs carry a content version (?v=…), so an exact cache hit is always current.
  // On a miss, fetch and keep it; offline, fall back to any cached version of the same file.
  ev.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (cacheable(res) || (res && res.type === 'opaque' && !sameOrigin)) {
        var copy = res.clone();
        caches.open(SHELL).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); });
  }));
});
