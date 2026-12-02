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
  const ctx = { self, caches, URL, Request: class { constructor(u, o) { this.url = new URL(u, 'https://x.test').href; this.o = o; } }, Promise, console,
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
  console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
})();
