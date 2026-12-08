// End-to-end browser checks over the Chrome DevTools Protocol (Node 22+, no npm packages).
//   chromium --headless --remote-debugging-port=9222 about:blank &
//   node tests/browser.test.js http://127.0.0.1:8000
'use strict';
const BASE = process.argv[2] || 'http://127.0.0.1:8000';
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const N = require('../tools/recipes.json').recipes.length;   // recipe count (count-agnostic checks)
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Each run gets its own throw-away browser context: empty storage, caches and service workers.
async function freshContextTarget() {
  const ver = await (await fetch(CDP + '/json/version')).json();
  const bws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise(r => bws.addEventListener('open', r, { once: true }));
  let id = 0;
  const send = (method, params = {}) => new Promise(r => { const i = ++id; bws.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === i) { bws.removeEventListener('message', h); r(m.result); } }); bws.send(JSON.stringify({ id: i, method, params })); });
  const { browserContextId } = await send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  return { url: ver.webSocketDebuggerUrl.replace(/browser\/.*$/, 'page/' + targetId), browser: bws };
}

async function open() {
  const t = await freshContextTarget();
  const ws = new WebSocket(t.url);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else events.push(m);
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  const page = {
    events,
    async go(path, w = 390, h = 900) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      await send('Page.navigate', { url: BASE + path });
      for (let i = 0; i < 60; i++) { await sleep(100); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(150);
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
      return r.result.result.value;
    },
    send,
    click: sel => page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`),
    close: () => { ws.close(); t.browser.close(); },
  };
  return page;
}

// Network emulation on a page does not reach its service worker, so switch the worker's target offline too.
let swWs = null;
async function swOffline(on) {
  if (!on && swWs) { swWs.close(); swWs = null; return true; }   // detaching ends the emulation
  const list = await (await fetch(CDP + '/json/list')).json();
  const sw = list.find(t => t.type === 'service_worker' && /\/sw\.js/.test(t.url));
  if (!sw) return false;
  const ws = new WebSocket(sw.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const send = (method, params = {}) => new Promise(r => { const i = ++id; ws.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === i) { ws.removeEventListener('message', h); r(m); } }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Network.enable');
  const r = await send('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  swWs = ws;   // keep attached while offline
  return !r.error;
}

(async () => {
  const p = await open();
  // --- catalogue + favourites (start from a clean browser: no storage, caches or service worker)
  await p.go('/index.php');
  await p.eval('localStorage.clear()');
  await p.go('/index.php');
  ok('no horizontal overflow on catalogue (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'), await p.eval('document.documentElement.scrollWidth'));
  ok('cards rendered', (await p.eval('document.querySelectorAll(".rcard").length')) === N);
  await p.click('[data-save="1"]');
  ok('heart toggles aria-pressed', await p.eval('document.querySelector(\'[data-save="1"]\').getAttribute("aria-pressed")') === 'true');
  ok('favourite stored', await p.eval('localStorage.getItem("rasoi.saved.v1")') === '[1]');
  await p.go('/index.php?saved=1');
  ok('saved view shows only favourites', await p.eval('[...document.querySelectorAll(".rcard")].filter(c=>!c.hidden).length') === 1);
  await p.click('[data-save="1"]');
  ok('saved view empty state', await p.eval('!document.querySelector("[data-saved-empty]").hidden'));

  // --- recipe: scaler + list
  await p.go('/recipe.php?r=pav-bhaji');
  ok('no horizontal overflow on recipe (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'), await p.eval('document.documentElement.scrollWidth'));
  const firstQty = () => p.eval('document.querySelector("[data-qty-for]").textContent');
  ok('base qty', (await firstQty()) === '3', await firstQty());
  await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]');
  ok('scaled to 8 servings', (await p.eval('document.querySelector("[data-servings-num]").textContent')) === '8');
  ok('qty doubled', (await firstQty()) === '6', await firstQty());
  ok('cook link carries servings', (await p.eval('document.querySelector("[data-cook-link]").getAttribute("href")')).includes('servings=8'));
  await p.eval('document.querySelector("[data-list-toggle]").click()');
  ok('tick adds to list', (await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length')) === 1);
  ok('nav count shows 1', (await p.eval('document.querySelector("[data-list-count]").textContent')) === '1');
  await p.click('[data-add-all]');
  ok('add all', (await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length')) === 14);
  await p.eval('document.querySelector("details.buy").open = true');
  ok('buy menu has 5 stores', (await p.eval('document.querySelector("details.buy[open] .buy-menu").children.length')) === 5);
  ok('buy links open in new tab safely', await p.eval('[...document.querySelectorAll(".store")].every(a=>a.target==="_blank" && a.rel.includes("noopener"))'));
  await p.go('/recipe.php?r=chole');
  await p.click('[data-add-all]');

  // --- list: merged
  await p.go('/list.php');
  ok('no horizontal overflow on list', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  const onion = await p.eval('[...document.querySelectorAll(".shop-item")].map(li=>li.textContent).find(t=>/Onions/.test(t))');
  ok('onions merged across Pav Bhaji (4 for 8) + Chole (2)', /^6(?!\d)/.test(onion.trim()) && /Pav Bhaji/.test(onion) && /Chole/.test(onion), onion);
  const wa = await p.eval('document.querySelector("[data-share]").href');
  ok('WhatsApp link', wa.startsWith('https://wa.me/?text=Shopping%20list'), wa.slice(0, 60));
  await p.eval('document.querySelector(".shop-item input").click()');
  ok('got-it tick persists', await p.eval('document.querySelector(".shop-item").classList.contains("is-got")'));
  ok('XSS-safe rendering (no injected elements)', await p.eval('(() => { const d = JSON.parse(localStorage.getItem("rasoi.list.v1")); d.items.push({id:"x:1",recipeId:999,recipeTitle:"<img src=x onerror=window.__pwn=1>",recipeSlug:"x",name:"<b>evil</b>",qty:1,unit:""}); localStorage.setItem("rasoi.list.v1", JSON.stringify(d)); return true; })()'));
  await p.go('/list.php');
  ok('injected markup shown as text', await p.eval('!window.__pwn && !document.querySelector(".shop-list b") && document.body.textContent.includes("<b>evil</b>")'));

  // --- cook mode
  await p.go('/cook.php?r=masala-chai&servings=2');
  ok('only first screen visible', await p.eval('[...document.querySelectorAll("[data-screen]")].filter(s=>!s.hidden).length') === 1);
  ok('position label', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Get ready');
  await p.click('[data-cook-next]');
  ok('step 1 shown', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Step 1 of 4');
  ok('progress bar moves', await p.eval('document.querySelector("[data-progress]").getAttribute("aria-valuenow")') === '1');
  await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-toggle]\').click()');
  await sleep(1300);
  const read = await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-read]\').textContent');
  ok('timer counts down', read === '1:59' || read === '1:58', read);
  await p.click('[data-cook-next]');
  await sleep(400);
  ok('running timer pill visible on other step', await p.eval('!document.querySelector("[data-running-timers]").hidden'));
  await p.eval('document.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight"}))');
  await p.click('[data-cook-next]');
  ok('next becomes Finish on last step', /Finish/.test(await p.eval('document.querySelector("[data-cook-next]").textContent')));
  await p.click('[data-cook-next]');
  ok('finished screen', await p.eval('!document.querySelector(".cook-finish").hidden && document.querySelector("[data-cook-pos]").textContent === "Finished"'));
  ok('serving tips on finish', await p.eval('document.querySelector(".cook-finish .serve").textContent.includes("Plating")'));
  await p.click('[data-cook-prev]');
  ok('back works', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Step 4 of 4');


  // ================================================================ v2
  // --- language toggle (English <-> Hindi), persisted, attributes swapped
  await p.go('/index.php');
  await p.eval('localStorage.clear()');
  await p.go('/index.php');
  ok('starts in English', await p.eval('document.documentElement.dataset.lang') === 'en');
  await p.click('[data-lang-toggle]');
  ok('toggle switches to Hindi', await p.eval('document.documentElement.dataset.lang === "hi" && document.documentElement.lang === "hi-IN"'));
  ok('Hindi heading visible', await p.eval('document.querySelector("#page-title").innerText.trim()') === 'आज क्या पक रहा है?');
  ok('Hindi placeholder', (await p.eval('document.querySelector("#f-q").placeholder')).startsWith('पनीर'));
  ok('Hindi recipe names on cards', await p.eval('[...document.querySelectorAll(".rcard-title")].some(t => t.innerText.includes("इडली"))'));
  ok('Hindi labels in the filter sheet', await p.eval('document.querySelector("#filters-title [data-l=hi]").textContent') === 'फ़िल्टर' && await p.eval('document.querySelector("[data-filters-show] [data-l=hi]").textContent') === 'व्यंजन दिखाएँ');
  // --- compact finder (PHP edition): the sheet submits to the server, ranking and intents run in PHP
  await p.eval('document.querySelector("[data-filters-open]").click()');
  ok('PHP edition: Filters opens the sheet', await p.eval('document.querySelector("#filters-sheet").open'));
  await p.eval('document.querySelector("#filters-sheet input[name=region][value=South]").click(); document.querySelector("#filters-sheet input[name=category][value=breakfast]").click(); document.querySelector("[data-filters-show]").click()');
  await sleep(800);
  ok('PHP edition: "Show recipes" filters on the server', /region=South/.test(await p.eval('location.search')) && await p.eval('[...document.querySelectorAll(".rcard")].every(c => /Breakfast/.test(c.textContent))') && await p.eval('document.querySelector("[data-filters-count]").textContent.trim()') === '2');
  ok('PHP edition: active chips for each filter', await p.eval('document.querySelectorAll(".active-row .achip").length') === 2);
  await p.go('/index.php?q=high+protein+dal');
  ok('PHP edition: filter words in the query become filters', await p.eval('document.querySelector("#f-q").value') === 'dal' && await p.eval('!!document.querySelector(".active-row .achip[data-k=goal]")'));
  await p.go('/index.php?q=butter+chicken');
  ok('PHP edition: best match first', /^Butter Chicken/.test(await p.eval('document.querySelector(".rcard-title").textContent')));
  await p.go('/index.php?q=chikn+tikka');
  ok('PHP edition: did you mean', await p.eval('document.querySelector(".dym a") && document.querySelector(".dym a").textContent') === 'chicken tikka');
  await p.go('/recipe/masala-dosa');
  ok('Hindi persists across pages', await p.eval('document.querySelector("h1").innerText.trim()') === 'मसाला डोसा');
  ok('Devanagari font loaded', await p.eval('document.fonts.ready.then(() => [...document.fonts].some(f => f.status === "loaded" && /U\\+0?900/i.test(f.unicodeRange)))'));
  ok('no horizontal overflow in Hindi (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  await p.click('[data-lang-toggle]');
  ok('toggle back to English', await p.eval('document.querySelector("h1").innerText.trim()') === 'Masala Dosa');

  // --- recipe page: JSON-LD, nutrition, swaps, similar, planner, print, review via fetch
  await p.go('/recipe/paneer-butter-masala');
  const ld = await p.eval('JSON.parse(document.querySelector(\'script[type="application/ld+json"]\').textContent)');
  ok('JSON-LD Recipe', ld['@type'] === 'Recipe' && ld.name === 'Paneer Butter Masala' && ld.recipeIngredient.length === 12 && ld.recipeInstructions.length === 5, ld.name);
  ok('JSON-LD nutrition', /kcal$/.test(ld.nutrition.calories));
  ok('nutrition panel labelled approximate', await p.eval('document.querySelector("[data-nutrition]").innerText.includes("Approximate")'));
  ok('swaps & tips listed', await p.eval('document.querySelectorAll("[data-subs] li").length') === 2);
  ok('4 similar recipes', await p.eval('document.querySelectorAll(".similar .rcard").length') === 4);
  ok('print button present', await p.eval('!!document.querySelector("[data-print]")'));
  await p.click('[data-plan-open]');
  ok('plan form opens', await p.eval('!document.querySelector("[data-plan-form]").hidden'));
  await p.eval('document.querySelector("#plan-day").value = "2"; document.querySelector("#plan-meal").value = "dinner"; document.querySelector("[data-plan-form] button[type=submit]").click()');
  ok('added to planner storage', await p.eval('JSON.stringify(JSON.parse(localStorage.getItem("rasoi.plan.v1")).slots["2:dinner"])') === '[{"id":78,"servings":4}]');
  await p.eval('document.querySelector("#rv-author").focus()');
  await sleep(3300);   // a human takes a few seconds; the fresh token enforces it
  await p.eval('document.querySelector("#rv-4").checked = true; document.querySelector("#rv-author").value = "Browser Test"; document.querySelector("#rv-body").value = "Rich and silky, would cook again."; document.querySelector("[data-review-form] button[type=submit]").click()');
  await sleep(800);
  ok('review sent with fetch, thank-you shown', await p.eval('!!document.querySelector(".reviews .ok-line") && document.querySelector(".reviews .ok-line").textContent.includes("Thank you")'));
  await p.go('/recipe/paneer-butter-masala');
  ok('pending review not public', await p.eval('!document.body.innerText.includes("Browser Test")'));

  // --- pantry matcher
  await p.go('/pantry.php');
  await sleep(400);
  ok('pantry loaded recipe data', /recipes ready to match/.test(await p.eval('document.querySelector("[data-pantry-count]").textContent')));
  await p.click('[data-pick="paneer"]'); await p.click('[data-pick="tomato"]');
  ok('picks become chips', await p.eval('document.querySelectorAll("[data-pantry-have] .chip").length') === 2);
  ok('pick buttons pressed', await p.eval('document.querySelector(\'[data-pick="paneer"]\').getAttribute("aria-pressed")') === 'true');
  const firstPct = await p.eval('parseInt(document.querySelector(".match-pct").textContent, 10)');
  ok('results ranked best first', firstPct > 0 && await p.eval('(() => { const v = [...document.querySelectorAll(".match")].map(e => parseFloat(e.dataset.score)); return v.every((x, i) => !i || v[i - 1] >= x); })()'), firstPct);
  ok('paneer dish near the top', await p.eval('[...document.querySelectorAll(".match-title")].slice(0, 5).some(a => /Paneer/.test(a.textContent))'));
  await p.eval('document.querySelector("#pantry-input").value = "दही"; document.querySelector("[data-pantry-add] button").click()');
  ok('Hindi ingredient typed -> curd', await p.eval('JSON.parse(localStorage.getItem("rasoi.pantry.v1")).have.includes("curd")'));
  await p.eval('document.querySelector("#pantry-input").value = "Onions"; document.querySelector("[data-pantry-add] button").click()');
  ok('plural typed -> onion', await p.eval('JSON.parse(localStorage.getItem("rasoi.pantry.v1")).have.includes("onion")'));
  ok('missing items have 5 buy links', await p.eval('document.querySelector(".match .buy-menu").children.length') === 5);
  await p.eval('localStorage.removeItem("rasoi.list.v1")');
  await p.eval('[...document.querySelectorAll(".match .btn")].find(b => /Add missing/.test(b.textContent)).click()');
  ok('add missing to shopping list', await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length') > 0);
  ok('veg-only hides non-veg', await p.eval('(() => { const c = document.querySelector("[data-pantry-veg]"); c.click(); return ![...document.querySelectorAll(".match-meta")].some(m => /non-veg/.test(m.textContent)); })()'));
  ok('no horizontal overflow on pantry (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  await p.eval('localStorage.setItem("rasoi.pantry.v1", JSON.stringify({have: ["<img src=x onerror=window.__pwn2=1>"], basics: true}))');
  await p.go('/pantry.php');
  ok('pantry renders stored text safely', await p.eval('!window.__pwn2 && !document.querySelector("[data-pantry-have] img") && document.querySelector("[data-pantry-have]").textContent.includes("<img")'));

  // --- weekly planner -> shopping list
  await p.eval('localStorage.removeItem("rasoi.list.v1"); localStorage.removeItem("rasoi.plan.v1")');
  await p.go('/planner.php');
  await sleep(400);
  ok('7 days x 3 meals', await p.eval('document.querySelectorAll(".day").length === 7 && document.querySelectorAll(".meal").length === 21'));
  await p.eval('(() => { document.querySelectorAll(".meal-pick")[0].click(); const q = document.querySelector("[data-pick-q]"); q.value = "Idli"; q.dispatchEvent(new Event("input")); document.querySelector("[data-pick-form]").requestSubmit(); })()');
  await p.eval('(() => { document.querySelectorAll(".meal-pick")[5].click(); const q = document.querySelector("[data-pick-q]"); q.value = "Sambar"; q.dispatchEvent(new Event("input")); document.querySelector("[data-pick-form]").requestSubmit(); })()');
  await p.eval('(() => { document.querySelectorAll(".meal-pick")[8].click(); const q = document.querySelector("[data-pick-q]"); q.value = "Idli"; q.dispatchEvent(new Event("input")); document.querySelector("[data-pick-form]").requestSubmit(); })()');
  ok('planner shows 3 dishes', await p.eval('document.querySelectorAll(".meal-item").length') === 3);
  ok('summary counts', /3 dishes planned/.test(await p.eval('document.querySelector("[data-plan-summary]").textContent')));
  await p.eval('(() => { const n = document.querySelector(".meal-item input"); n.value = "8"; n.dispatchEvent(new Event("change")); })()');
  ok('servings edited', await p.eval('JSON.parse(localStorage.getItem("rasoi.plan.v1")).slots["0:breakfast"][0].servings') === 8);
  ok('no horizontal overflow on planner (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  await p.click('[data-plan-list]');
  await sleep(900);
  ok('make list goes to the list page', /list\.php$/.test(await p.eval('location.pathname')));
  const idliRice = await p.eval('[...document.querySelectorAll(".shop-item")].map(li => li.textContent).find(t => /Idli rice/.test(t)) || ""');
  ok('idli rice merged across two days (2 cups x 8/4 + 2 cups)', /^\s*6 cups/.test(idliRice), idliRice.slice(0, 40));
  ok('list links back to pretty recipe URLs', await p.eval('[...document.querySelectorAll(".list-recipes a")].every(a => a.getAttribute("href").startsWith("/recipe/"))'));

  // --- PWA: manifest, service worker, offline reading
  await p.go('/recipe/kerala-fish-curry');
  ok('manifest linked', await p.eval('fetch(document.querySelector(\'link[rel="manifest"]\').href).then(r => r.json()).then(m => m.display === "standalone" && m.icons.length === 3)'));
  ok('service worker active', await p.eval('Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(r => setTimeout(() => r(false), 5000))])'));
  ok('app shell precached', await p.eval('caches.match("/offline.php").then(r => !!r)'));
  await p.go('/recipe/kerala-fish-curry');   // now controlled: page goes into the cache
  await sleep(600);
  await p.send('Network.enable');
  const offFrom = p.events.length;
  await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok('service worker switched offline', await swOffline(true));
  ok('really offline (network fetch fails)', await p.eval('fetch("/api.php?v=nothing-cached-" + Date.now()).then(r => r.status === 0, () => true)'));
  await p.go('/recipe/kerala-fish-curry');
  ok('viewed recipe opens offline', await p.eval('document.querySelector("h1") && document.querySelector("h1").innerText.includes("Kerala Fish Curry")'));
  ok('styles work offline', await p.eval('getComputedStyle(document.body).fontFamily.includes("Hind")'));
  await p.go('/recipe/laal-maas');
  ok('unvisited page shows offline fallback', await p.eval('document.body.innerText.includes("You are offline")'), await p.eval('document.title + " | " + document.body.innerText.slice(0, 120)'));
  await p.go('/list.php');
  ok('shopping list works offline', await p.eval('document.querySelectorAll(".shop-item").length') > 0);
  await p.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await swOffline(false);
  const offTo = p.events.length;

  // --- v2 pages, overflow at desktop
  for (const path of ['/pantry.php', '/planner.php', '/recipe/paneer-butter-masala', '/index.php?tag=navratri']) {
    await p.go(path, 1280, 900);
    ok('no overflow at 1280: ' + path, await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  }

  // --- desktop overflow checks
  for (const path of ['/index.php', '/recipe.php?r=hyderabadi-chicken-dum-biryani', '/list.php', '/cook.php?r=pav-bhaji', '/admin/login.php']) {
    await p.go(path, 1280, 900);
    ok('no overflow at 1280: ' + path, await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  }
  // --- console errors / CSP violations
  const errs = p.events.filter((e, i) => !(i >= offFrom && i < offTo && e.method === 'Log.entryAdded') && ((e.method === 'Runtime.exceptionThrown') || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/favicon/.test(e.params.entry.url || '') && !/ERR_INTERNET_DISCONNECTED/.test(e.params.entry.text || ''))));
  ok('no JS errors or CSP violations', errs.length === 0, errs.slice(0, 3).map(e => e.params.entry ? e.params.entry.text : e.params.exceptionDetails.text));

  await p.eval('localStorage.clear()');
  p.close();
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
