// Node tests for sw.js cache handling with a fake Cache API: deploys keep offline pages (B10),
// "warm" messages cache cook mode for an opened recipe (B2) and saved recipes (U12).
//   node tests/sw.test.js [path/to/sw.js]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const SW = process.argv[2] || path.join(__dirname, '..', 'sw.js');
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; } }

function harness(initial = {}, fetchImpl) {
  const stores = new Map(Object.entries(initial).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const keyOf = r => (typeof r === 'string' ? r : r.url);
  const cacheObj = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      put: async (req, res) => { m.set(keyOf(req), res); },
      add: async req => { m.set(keyOf(req), { ok: true, url: keyOf(req) }); },
      match: async req => m.get(keyOf(req)),
      keys: async () => [...m.keys()].map(url => ({ url })),
      delete: async req => m.delete(keyOf(req)),
    };
  };
  const caches = {
    open: async n => cacheObj(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n),
    match: async req => { for (const m of stores.values()) if (m.has(keyOf(req))) return m.get(keyOf(req)); },
  };
  const listeners = {};
  const self = {
    location: new URL('https://x.test/rasoi-/sw.js'), registration: { scope: 'https://x.test/rasoi-/' },
    addEventListener: (type, fn) => { listeners[type] = fn; }, skipWaiting: async () => {}, clients: { claim: async () => {} },
  };
  const ctx = { self, caches, URL, Request: class { constructor(u, o) { this.url = new URL(u, 'https://x.test').href; this.o = o; } }, Promise, console, Headers, Response,
    fetch: fetchImpl || (async req => ({ ok: true, type: 'basic', url: keyOf(req), headers: { get: () => '' }, clone() { return this; } })), setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(SW, 'utf8'), ctx);
  const fire = async (type, ev) => { let p; ev.waitUntil = x => { p = x; }; ev.respondWith = x => { p = x; }; listeners[type](ev); return p; };
  return { stores, fire, ctx };
}

(async () => {
  await t('B10 activate keeps the offline pages cache and migrates a versioned one', async () => {
    const h = harness({ 'rasoi-v2.0.1-shell': { 'https://x.test/rasoi-/assets/css/app.css?v=1': {} },
                        'rasoi-v2.0.1-pages': { 'https://x.test/rasoi-/recipe/chole/': { ok: true } },
                        'other-app-cache': { 'https://x.test/a': {} } });
    await h.fire('activate', {});
    const names = [...h.stores.keys()];
    assert.ok(!names.includes('rasoi-v2.0.1-shell'), 'old shell dropped');
    assert.ok(!names.includes('rasoi-v2.0.1-pages'), 'versioned pages cache folded in');
    const pages = names.find(n => /pages/.test(n));
    assert.ok(pages, 'a pages cache remains: ' + names);
    assert.ok(h.stores.get(pages).has('https://x.test/rasoi-/recipe/chole/'), 'recipe read before the deploy is still offline');
    assert.ok(names.includes('other-app-cache'), 'caches that are not Rasoi\'s are left alone');
  });
  await t('B10 pages cache name does not depend on VERSION', async () => {
    const src = fs.readFileSync(SW, 'utf8');
    assert.ok(!/PAGES\s*=\s*VERSION/.test(src), 'PAGES must not be derived from VERSION');
  });
  await t('B2/U12 a warm message caches the cook page (and recipe page) for offline use', async () => {
    const h = harness({});
    await h.fire('message', { data: { type: 'warm', urls: ['/rasoi-/cook/chole/?servings=4', '/rasoi-/recipe/chole/', 'https://evil.test/x'] } });
    const pages = [...h.stores.entries()].find(([n]) => /pages/.test(n));
    assert.ok(pages && pages[1].has('https://x.test/rasoi-/cook/chole/?servings=4'), 'cook page cached');
    assert.ok(pages[1].has('https://x.test/rasoi-/recipe/chole/'), 'recipe page cached');
    assert.ok(![...pages[1].keys()].some(k => k.includes('evil.test')), 'only same-origin pages in scope');
  });
  await t('photos are not precached', async () => {
    const h = harness({});
    await h.fire('install', {});
    const all = [...h.stores.values()].flatMap(m => [...m.keys()]);
    assert.ok(all.length > 5, 'something precached');
    assert.ok(!all.some(k => k.includes('/assets/photos/')), 'no photo in the precache');
  });
  await t('a photo is cached when first shown, in its own capped cache', async () => {
    const h = harness({});
    const req = { url: 'https://x.test/rasoi-/assets/photos/chole-400.webp?v=abc', method: 'GET', mode: 'no-cors' };
    const res = await h.fire('fetch', { request: req });
    assert.ok(res && res.ok, 'served');
    await new Promise(r => setTimeout(r, 10));
    assert.ok(h.stores.get('rasoi-photos') && h.stores.get('rasoi-photos').has(req.url), 'kept in rasoi-photos');
    const big = {}; for (let i = 0; i < 160; i++) big['https://x.test/rasoi-/assets/photos/p' + i + '-400.webp'] = { ok: true };
    const h2 = harness({ 'rasoi-photos': big });
    await h2.fire('activate', {});
    assert.ok(h2.stores.get('rasoi-photos').size <= 150, 'capped at MAX_PHOTOS: ' + h2.stores.get('rasoi-photos').size);
    assert.ok(!h2.stores.get('rasoi-photos').has('https://x.test/rasoi-/assets/photos/p0-400.webp'), 'oldest dropped first');
  });
  await t('deploys keep the photo cache and never touch the AI model cache', async () => {
    const h = harness({ 'rasoi-photos': { 'https://x.test/rasoi-/assets/photos/a-400.webp': { ok: true } },
                        'cactus-models-4.0.0': { 'https://huggingface.co/Cactus-Compute/mirage/resolve/x/mirage.cact': { ok: true } } });
    await h.fire('activate', {});
    assert.ok(h.stores.has('rasoi-photos') && h.stores.get('rasoi-photos').size === 1, 'photos survive');
    assert.ok(h.stores.has('cactus-models-4.0.0') && h.stores.get('cactus-models-4.0.0').size === 1, 'models survive');
  });
  await t('the cross-origin model download is not intercepted', async () => {
    const h = harness({});
    const r = await h.fire('fetch', { request: { url: 'https://huggingface.co/Cactus-Compute/whistle/resolve/x/whistle.cact', method: 'GET', mode: 'cors' } });
    assert.strictEqual(r, undefined);
  });
  // v3.5 Smart Scan
  await t('VERSION is rasoi-v3.7.1', async () => {
    assert.ok(/var VERSION = 'rasoi-v3\.7\.1(-static-[0-9a-f]+)?';/.test(fs.readFileSync(SW, 'utf8')));
  });
  // v3.6 recipe videos: the worker never touches YouTube (not cached, not intercepted)
  await t('v3.6 YouTube player, thumbnails and video streams are never intercepted or cached', async () => {
    const h = harness({});
    for (const url of ['https://www.youtube-nocookie.com/embed/b7yuoRk227Y?rel=0', 'https://i.ytimg.com/vi/b7yuoRk227Y/hqdefault.jpg', 'https://rr1---sn-x.googlevideo.com/videoplayback?id=1']) {
      const r = await h.fire('fetch', { request: { url, method: 'GET', mode: url.indexOf('/embed/') > 0 ? 'navigate' : 'no-cors', destination: url.indexOf('/embed/') > 0 ? 'iframe' : 'image' } });
      assert.strictEqual(r, undefined, url);
    }
    const all = [...h.stores.values()].flatMap(m => [...m.keys()]);
    assert.ok(!all.some(k => /youtube|ytimg|googlevideo/.test(k)));
  });
  await t('the scan model is never precached and the scan runtime binary is never intercepted', async () => {
    const h = harness({});
    await h.fire('install', {});
    const all = [...h.stores.values()].flatMap(m => [...m.keys()]);
    assert.ok(!all.some(k => /\.onnx|vendor\/ort|scan-labels|cactus\.wasm/.test(k)), all.filter(k => /onnx|ort|wasm/.test(k)).join());
    const r = await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/assets/vendor/ort/1.22.0/ort-wasm-simd-threaded.jsep.wasm', method: 'GET', mode: 'cors', destination: '' } });
    assert.strictEqual(r, undefined, 'left to the scan worker (it keeps it, checked, in scan-models-v1)');
    const m = await h.fire('fetch', { request: { url: 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/x/onnx/vision_model_q4.onnx', method: 'GET', mode: 'cors' } });
    assert.strictEqual(m, undefined, 'cross-origin model download not intercepted');
  });
  await t('deploys never touch the scan model cache', async () => {
    const h = harness({ 'scan-models-v1': { 'https://huggingface.co/x/vision_model_q4.onnx': { ok: true } } });
    await h.fire('activate', {});
    assert.ok(h.stores.has('scan-models-v1') && h.stores.get('scan-models-v1').size === 1);
  });
  await t('only the scan page (and worker scripts) get the isolation headers that let the scan use threads', async () => {
    const real = async req => new Response('<p>x</p>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    const h = harness({}, real);
    const scan = await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/scan/', method: 'GET', mode: 'navigate', destination: 'document' } });
    assert.strictEqual(scan.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
    assert.strictEqual(scan.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp');
    assert.strictEqual(await scan.text(), '<p>x</p>', 'body kept');
    const home = await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/', method: 'GET', mode: 'navigate', destination: 'document' } });
    assert.ok(!home.headers.get('Cross-Origin-Embedder-Policy'), 'other pages keep their popups working');
    const w = await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/assets/js/scan-worker.js?v=1', method: 'GET', mode: 'same-origin', destination: 'worker' } });
    assert.strictEqual(w.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp');
  });
  // v3.5.1 A1: GitHub Pages sends max-age=600, so a network-first fetch(req) could answer from the HTTP cache and show
  // the page from before a deploy (old asset hashes) for 10 minutes, and keep that stale copy for offline.
  await t('A1 page navigations and warm fetches revalidate with the server (cache: no-cache)', async () => {
    const seen = [];
    const h = harness({}, async (req, init) => { seen.push({ url: typeof req === 'string' ? req : req.url, cache: init && init.cache }); return { ok: true, type: 'basic', headers: { get: () => '' }, clone() { return this; } }; });
    await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/recipe/chole/', method: 'GET', mode: 'navigate', destination: 'document' } });
    await h.fire('message', { data: { type: 'warm', urls: ['https://x.test/rasoi-/cook/chole/'] } });
    await new Promise(r => setTimeout(r, 20));
    const nav = seen.find(x => /recipe\/chole/.test(x.url)), warm = seen.find(x => /cook\/chole/.test(x.url));
    assert.ok(nav && nav.cache === 'no-cache', 'navigation: ' + JSON.stringify(nav));
    assert.ok(warm && warm.cache === 'no-cache', 'warm: ' + JSON.stringify(warm));
  });
  await t('A1 versioned assets still come from the cache first (no extra network)', async () => {
    let calls = 0;
    const h = harness({ 'rasoi-v3.7.1-shell': { 'https://x.test/rasoi-/assets/js/app.js?v=1': { ok: true, hit: 1 } } }, async () => { calls++; return { ok: true }; });
    const r = await h.fire('fetch', { request: { url: 'https://x.test/rasoi-/assets/js/app.js?v=1', method: 'GET', mode: 'no-cors', destination: 'script' } });
    assert.ok(r && r.hit === 1 && calls === 0);
  });
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
})();
