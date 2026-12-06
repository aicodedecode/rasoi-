/* Rasoi service worker: installable PWA + offline reading.
   - App shell (CSS, JS, fonts, icons, list/planner/pantry, offline page, recipe data) is precached per VERSION.
   - Pages: network first (falls back to the saved copy after a few seconds on a slow line); every recipe you open
     is kept (up to MAX_PAGES), and so is its cook mode, so "Start cooking" works offline. Saved recipes are kept too.
   - The pages cache does NOT change name with VERSION, so a new deploy never wipes what you saved for offline
     reading; caches from older versions are folded into it on activate.
   - Assets: versioned URLs, cache first; offline falls back to any cached copy.
   - Recipe photos (assets/photos/) are NOT precached: each one is cached the first time it is shown, in its own
     cache (PHOTOS, at most MAX_PHOTOS files, oldest dropped first) that also survives deploys.
   - The on-device AI models live in Cache Storage under "cactus-models-…" (voice, assets/js/ai-worker.js) and
     "scan-models-v1" (Smart Scan, assets/js/scan-worker.js); this worker never touches those caches, never precaches
     a model and never intercepts the cross-origin model downloads or the scan runtime binary.
   - Never caches POSTs, the admin area, the review endpoint or responses marked no-store. */
'use strict';
var VERSION = 'rasoi-v3.5.1';
var SHELL = VERSION + '-shell', PAGES = 'rasoi-pages', MAX_PAGES = 120, PHOTOS = 'rasoi-photos', MAX_PHOTOS = 150, NET_TIMEOUT = 4000;
var SCOPE = new URL(self.registration ? self.registration.scope : './', self.location).pathname; // e.g. "/" or "/recipes/"
var PRECACHE = ['', 'offline.php', 'list.php', 'planner.php', 'pantry.php', 'inventory.php', 'health.php', 'profile.php', 'scan.php', 'api.php?v=recipes', 'manifest.webmanifest',
  'assets/css/app.css', 'assets/js/lang.js', 'assets/js/core.js', 'assets/js/app.js', 'assets/js/recipe.js', 'assets/js/list.js',
  'assets/js/cook.js', 'assets/js/catalogue.js', 'assets/js/finder.js', 'assets/js/pantry.js', 'assets/js/planner.js', 'assets/js/health.js',
  'assets/js/kitchen.js', 'assets/js/inventory.js', 'assets/js/cooked.js', 'assets/js/produce.js', 'assets/js/scan.js', 'assets/js/profile.js', 'assets/js/ai.js', 'assets/data/produce.json',
  'assets/fonts/eczar-latin.woff2', 'assets/fonts/hind-400.woff2', 'assets/fonts/hind-500.woff2', 'assets/fonts/hind-600.woff2',
  'assets/fonts/hind-devanagari-400.woff2', 'assets/fonts/hind-devanagari-600.woff2',
  'assets/img/favicon.svg', 'assets/img/icon-192.png'].map(function (p) { return SCOPE + p; });

function isOurs(name) { return name.indexOf('rasoi-') === 0; }

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(SHELL).then(function (c) {
    // Add one by one so a single failure doesn't block the worker.
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

// Move every entry of an old versioned "-pages" cache into PAGES, then drop it.
function migrate(oldName) {
  return Promise.all([caches.open(oldName), caches.open(PAGES)]).then(function (cs) {
    return cs[0].keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return cs[0].match(k).then(function (res) { return res ? cs[1].put(k, res) : null; });
      }));
    });
  }).then(function () { return caches.delete(oldName); });
}

self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return isOurs(k) && k !== SHELL && k !== PAGES && k !== PHOTOS; }).map(function (k) {
      return /-pages$/.test(k) ? migrate(k) : caches.delete(k);
    }));
  }).then(function () { return trim(PAGES); }).then(function () { return trim(PHOTOS, MAX_PHOTOS); }).then(function () { return self.clients.claim(); }));
});

function cacheable(res) {
  return res && res.ok && res.type !== 'opaqueredirect' && !/no-store/.test((res.headers && res.headers.get('Cache-Control')) || '');
}
function trim(cacheName, max) {
  max = max || MAX_PAGES;
  return caches.open(cacheName).then(function (c) {
    return c.keys().then(function (keys) {
      if (keys.length <= max) return;
      return Promise.all(keys.slice(0, keys.length - max).map(function (k) { return c.delete(k); }));
    });
  });
}
function inScope(url) {
  return url.origin === self.location.origin && url.pathname.indexOf(SCOPE) === 0 && url.pathname.indexOf(SCOPE + 'admin/') !== 0
    && url.pathname !== SCOPE + 'review.php' && url.pathname !== SCOPE + 'install.php';
}
function savePage(req, res) {
  if (!cacheable(res)) return Promise.resolve();
  var copy = res.clone();
  return caches.open(PAGES).then(function (c) { return c.put(req, copy); }).then(function () { return trim(PAGES); });
}

// Pages ask to keep other pages for offline use: the cook mode of a recipe you opened (B2), a recipe you saved (U12).
self.addEventListener('message', function (ev) {
  var d = ev.data || {};
  if (d.type !== 'warm' || !Array.isArray(d.urls)) return;
  var work = Promise.all(d.urls.slice(0, 6).map(function (u) {
    var url;
    try { url = new URL(u, self.location.href); } catch (e) { return null; }
    if (!inScope(url)) return null;
    return caches.open(PAGES).then(function (c) { return c.match(url.href); }).then(function (hit) {
      if (hit) return null;
      return fetch(url.href, { credentials: 'same-origin', cache: 'no-cache' }).then(function (res) { return savePage(url.href, res); }).catch(function () {});
    });
  }));
  if (ev.waitUntil) ev.waitUntil(work);
});

// Smart Scan runs its model on several CPU threads only in a cross-origin-isolated page (COOP + COEP headers), which
// GitHub Pages cannot send. So the scan page, and the workers it starts, get those headers here. Only /scan/: it loads
// nothing from other sites (the model download is a CORS fetch, which isolation allows), and isolation would break
// the grocery-shop popups elsewhere. Without this worker (first visit) the scan still works, on one thread.
function isolatedPage(url) { return url.pathname === SCOPE + 'scan/' || url.pathname === SCOPE + 'scan.php'; }
function isolate(res) {
  if (!res || res.type === 'opaque' || res.type === 'opaqueredirect' || res.type === 'error') return res;
  var h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

function cachedPage(req) {
  return caches.match(req, { ignoreSearch: false }).then(function (hit) {
    return hit || caches.match(req, { ignoreSearch: true });
  });
}

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin) return;
  if (url.pathname.indexOf(SCOPE + 'admin/') === 0 || url.pathname === SCOPE + 'review.php' || url.pathname === SCOPE + 'install.php') return;
  // Smart Scan's runtime binary (~22 MB) is never cached here: assets/js/scan-worker.js keeps it, checked, with the
  // scan model in "scan-models-v1", and only after the cook turns Smart Scan on.
  if (url.pathname.indexOf(SCOPE + 'assets/vendor/ort/') === 0 && /\.wasm$/.test(url.pathname)) return;
  if (/\.(onnx|cact)$/.test(url.pathname)) return;   // model weights, wherever they are served from

  // Pages: network first; on a slow line show the saved copy after NET_TIMEOUT; offline → saved copy → offline page.
  // cache: 'no-cache' revalidates with the server (a cheap 304 when nothing changed): GitHub Pages sends max-age=600,
  // so a plain fetch could answer from the HTTP cache with the page from before a deploy (v3.5.1 A1).
  if (req.mode === 'navigate') {
    var net = fetch(req, { cache: 'no-cache' }).then(function (res) { savePage(req, res); return res; });
    var iso = isolatedPage(url);
    ev.respondWith(new Promise(function (resolve0) {
      var resolve = function (r) { resolve0(iso ? Promise.resolve(r).then(isolate) : r); };
      var done = false, timer = setTimeout(function () {
        cachedPage(req).then(function (hit) { if (hit && !done) { done = true; resolve(hit); } });
      }, NET_TIMEOUT);
      net.then(function (res) { if (!done) { done = true; clearTimeout(timer); resolve(res); } }, function () {
        clearTimeout(timer);
        if (done) return;
        cachedPage(req).then(function (hit) { done = true; resolve(hit || caches.match(SCOPE + 'offline.php')); });
      });
    }));
    return;
  }

  // Recipe data: network first so the pantry/planner see new recipes, cache when offline.
  if (url.pathname === SCOPE + 'api.php') {
    ev.respondWith(fetch(req).then(function (res) {
      if (cacheable(res)) { var copy = res.clone(); caches.open(SHELL).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }

  // Recipe photos: cache on view (never precached), capped; offline → any cached copy of that photo.
  if (url.pathname.indexOf(SCOPE + 'assets/photos/') === 0) {
    ev.respondWith(caches.open(PHOTOS).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (cacheable(res)) { var copy = res.clone(); c.put(req, copy).then(function () { return trim(PHOTOS, MAX_PHOTOS); }); }
          return res;
        }).catch(function () { return c.match(req, { ignoreSearch: true }); });
      });
    }));
    return;
  }

  // Static assets: URLs carry a content version (?v=…), so an exact cache hit is always current.
  // Worker scripts carry the isolation headers too, so the isolated scan page may start them.
  var worker = req.destination === 'worker';
  ev.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (cacheable(res)) { var copy = res.clone(); caches.open(SHELL).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); });
  }).then(function (res) { return worker ? isolate(res) : res; }));
});
