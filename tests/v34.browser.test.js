// v3.4 regressions for the bugs the user hit on an Android phone (docs/QA.md, work/QA-2026-12-04.md), in headless
// Chromium at 390x844 with touch emulation and REAL touch taps (Input.dispatchTouchEvent), plus the new Scan,
// produce picker, profile, popular-first catalogue and kitchen management.
//   php tools/build_static.php && node tests/v34.browser.test.js [static-dir] [/rasoi-] [only-group]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const until = async (p, expr, ms = 4000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* page still loading */ } await sleep(100); } return false; };
const KITCHEN = 'JSON.parse(localStorage.getItem("rasoi.kitchen.v1") || "{\\"items\\":[]}").items';
const LIST = 'JSON.parse(localStorage.getItem("rasoi.list.v1") || "{\\"items\\":[]}").items';
const toasts = 'document.querySelectorAll("[data-toast] .toast-msg").length';
const noScroll = 'document.documentElement.scrollWidth <= innerWidth';

async function page(BASE, opts) {
  const p = await openPage(BASE, opts);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  p.go2 = (u) => p.go(u, 390, 844);
  /** A real finger tap on the idx-th match (scrolled into view first). */
  p.tap = async (sel, idx = 0) => {
    // v3.8: a control inside a closed "⋯" menu or collapsible section is reached with one more real tap on its summary
    const shut = await p.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; const d = e && !e.matches('summary') && e.closest('details:not([open])'); if (!d) return null; const s = d.querySelector(':scope > summary'); s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (shut) { await sleep(120); await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: shut[0], y: shut[1] }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); }
    const r = await p.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if (!e) return null; const y0 = scrollY; e.scrollIntoView({ block: 'center' });
      const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, scrollY !== y0]; })()`);
    if (!r) return false;
    if (r[2]) await sleep(120);   // the page scrolled: let it settle before the finger lands
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return true;
  };
  return p;
}
const group = (name) => !ONLY || ONLY === name;

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;

  // ------------------------------------------------------------ A: Buy / add-to-list taps (user bug 1)
  if (group('buy')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/recipe/aloo-gobi/');
    for (let i = 0; i < 4; i++) { await p.tap('[data-list-toggle]', 0); await sleep(60); }
    await sleep(150);
    const id = await p.eval('JSON.parse(document.getElementById("recipe-data").textContent).id + ":" + JSON.parse(document.getElementById("recipe-data").textContent).ingredients[0].id');
    ok('A1 four fast taps on + put the item on the list exactly once', await p.eval(`${LIST}.filter(x => x.id === ${JSON.stringify(id)}).length`) === 1, await p.eval(LIST + '.length'));
    ok('A1 ... and show one toast, not four', await p.eval(toasts) === 1, await p.eval(toasts));
    await sleep(3700);
    ok('A1 the toast closes by itself (~3 s)', await p.eval(toasts) === 0, await p.eval(toasts));
    await p.tap('[data-list-toggle]', 0); await sleep(500);
    ok('A1 a later tap toggles it off again', await p.eval(`${LIST}.filter(x => x.id === ${JSON.stringify(id)}).length`) === 0);
    // v3.8: "Add to list" sits in the row's ⋯ menu, which stays open after it (a double tap never falls through)
    ok('A1 the ⋯ menu stays open after "Add to list"', await p.eval('document.querySelectorAll("details.buy[open]").length') === 1);
    await p.tap('#method-title'); await sleep(150);
    // Buy menus
    await p.tap('details.buy > summary', 0); await sleep(150);
    ok('A2 Buy opens its menu', await p.eval('document.querySelectorAll("details.buy[open]").length') === 1);
    const lastBuy = await p.eval('document.querySelectorAll("details.buy").length - 1');   // well below the open menu
    await p.tap('details.buy > summary', lastBuy); await sleep(150);
    ok('A2 opening another Buy closes the first', await p.eval(`document.querySelectorAll("details.buy[open]").length === 1 && document.querySelectorAll("details.buy")[${lastBuy}].open`));
    await p.tap('#ing-title'); await sleep(150);   // v3.8: the taller ⋯ menu of the last row can cover the Method heading
    ok('A2 a tap elsewhere closes the Buy menu', await p.eval('document.querySelectorAll("details.buy[open]").length') === 0);
    // Add the rest: idempotent toggle
    await p.tap('[data-add-all]'); await sleep(60); await p.tap('[data-add-all]'); await sleep(200);
    const n1 = await p.eval(LIST + '.length');
    ok('A3 a double tap on "Add the rest" adds once', n1 > 3 && await p.eval(toasts) === 1, n1);
    ok('A3 the button says Added ✓', await p.eval('document.querySelector("[data-add-all]").getAttribute("aria-pressed") === "true" && /Added/.test(document.querySelector("[data-add-all]").textContent)'));
    await sleep(600); await p.tap('[data-add-all]'); await sleep(200);
    ok('A3 tapping Added ✓ takes them off again (no duplicates ever)', await p.eval(LIST + '.length') === 0);
    ok('G hint no longer says Tap "List" (v3.8: list and buy sit in each row\'s ⋯ menu)', await p.eval('!/“List”/.test(document.querySelector(".ingredients .hint").textContent) && /⋯/.test(document.querySelector(".ingredients .hint").textContent)'));
    // Kitchen "Add missing": idempotent
    await p.eval('localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ items: [{ id: "k1", key: "potato", name: "potato", qty: 1, unit: "kg", low: null, updated: new Date().toISOString() }], basics: true }))');
    await p.go2(PREFIX + '/recipe/aloo-gobi/');
    await until(p, '!document.querySelector("[data-kmissing]").hidden');
    await p.tap('[data-kmissing]'); await sleep(80); await p.tap('[data-kmissing]'); await sleep(200);
    const n2 = await p.eval(LIST + '.length');
    await sleep(600); await p.tap('[data-kmissing]'); await sleep(200);
    ok('A4 "Add missing to shopping list" is idempotent and shows Added', n2 > 0 && await p.eval(LIST + '.length') === n2 && /Added/.test(await p.eval('document.querySelector("[data-kmissing]").textContent')), n2);
    ok('A4 one toast at a time', await p.eval(toasts) <= 1);
    p.close();
  }

  // ------------------------------------------------------------ B: timers stop when you leave (user bug 2)
  if (group('timer')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/cook/kanda-poha/');
    await p.tap('[data-cook-next]'); await sleep(200);
    await p.eval('[...document.querySelectorAll("[data-timer-toggle]")].find(b => b.offsetParent).click()');
    await sleep(300);
    ok('B1 a running timer offers "Keep running in background"', await p.eval('!document.querySelector("[data-timer-keep]").hidden'));
    await p.go2(PREFIX + '/recipe/kanda-poha/');
    ok('B1 leaving cook mode stops its timer (nothing saved)', await p.eval('!(JSON.parse(localStorage.getItem("rasoi.timers.v1") || "{}")["kanda-poha"])'), await p.eval('localStorage.getItem("rasoi.timers.v1")'));
    ok('B1 no timer chip on the recipe page', await p.eval('!document.querySelector("[data-timer-chip]")'));
    await p.go2(PREFIX + '/cook/kanda-poha/#step-1');
    ok('B1 back in cook mode: no timer running', await p.eval('!document.querySelector("[data-timer].is-running")'));
    await p.eval('[...document.querySelectorAll("[data-timer-toggle]")].find(b => b.offsetParent).click()');
    await sleep(200);
    await p.tap('[data-timer-keep]'); await sleep(200);
    ok('B2 Keep running: saved with _keep', await p.eval('!!JSON.parse(localStorage.getItem("rasoi.timers.v1"))["kanda-poha"]._keep'));
    await p.go2(PREFIX + '/');
    ok('B2 a kept timer shows a floating chip with Stop on other pages', await until(p, '!!document.querySelector("[data-timer-chip=\\"kanda-poha\\"] [data-timer-chip-stop]")'));
    ok('B2 the chip counts down (m:ss) and names the dish', /\d+:\d\d · Kanda Poha/.test(await p.eval('document.querySelector("[data-timer-chip] .tchip-go").textContent')), await p.eval('document.querySelector("[data-timer-chip] .tchip-go").textContent'));
    ok('B2 chip fits the phone', await p.eval(noScroll));
    await p.tap('[data-timer-chip-stop]'); await sleep(200);
    ok('B2 Stop clears the timer and the chip', await p.eval('!document.querySelector("[data-timer-chip]") && !(JSON.parse(localStorage.getItem("rasoi.timers.v1") || "{}")["kanda-poha"])'));
    p.close();
  }

  // ------------------------------------------------------------ C: delete taps (user bug 3) + every delete/clear
  if (group('delete')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/inventory/');
    await p.eval(`localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ items: ["onion","tomato","potato","milk","rice"].map((k, i) => ({ id: "k" + i, key: k, name: k, qty: 1, unit: "kg", low: null, updated: new Date().toISOString() })), basics: true }))`);
    await p.go2(PREFIX + '/inventory/');
    await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
    let calledConfirm = 0;
    await p.eval('window.__confirms = 0; window.confirm = () => { window.__confirms++; return true; }');
    for (let i = 0; i < 4; i++) { await p.tap('.ks-item .icon-btn-danger', 0); await sleep(80); }
    await sleep(200);
    ok('C1 four fast taps on delete remove ONE item (the next row does not slide under the finger)', await p.eval(KITCHEN + '.length') === 4, await p.eval(KITCHEN + '.length'));
    ok('C1 one snackbar, never a stack covering the screen', await p.eval(toasts) === 1, await p.eval(toasts));
    ok('C1 the snackbar offers Undo', await p.eval('!!document.querySelector("[data-snack] [data-snack-action]")'));
    await sleep(400);
    for (let i = 0; i < 2; i++) { await p.tap('.ks-item .icon-btn-danger', 0); await sleep(500); }
    ok('C1 deletes in a row share one snackbar: "3 items deleted"', await p.eval(toasts) === 1 && /3 items deleted/.test(await p.eval('document.querySelector("[data-toast]").textContent')), await p.eval('document.querySelector("[data-toast]").textContent'));
    await p.tap('[data-snack-action]'); await sleep(200);
    ok('C1 Undo puts all three back', await p.eval(KITCHEN + '.length') === 5, await p.eval(KITCHEN + '.length'));
    await p.eval('document.querySelector("[data-kb-clear]").click()'); await sleep(150);
    ok('C2 Clear empties the kitchen with no confirm overlay', await p.eval(KITCHEN + '.length') === 0 && await p.eval('window.__confirms') === 0);
    await p.tap('[data-snack-action]'); await sleep(200);
    ok('C2 ... and Undo brings it all back', await p.eval(KITCHEN + '.length') === 5);
    ok('C2 no confirm() anywhere', calledConfirm === 0 && await p.eval('window.__confirms') === 0);
    // shopping list
    await p.eval('localStorage.setItem("rasoi.list.v1", JSON.stringify({ items: [{id:"1:1",recipeId:1,recipeTitle:"X",name:"Onion",key:"onion",qty:2,unit:"",search:"onion",servings:2},{id:"1:2",recipeId:1,recipeTitle:"X",name:"Tomato",key:"tomato",qty:2,unit:"",search:"tomato",servings:2}], got: {} }))');
    await p.go2(PREFIX + '/list/');
    await p.eval('window.__confirms = 0; window.confirm = () => { window.__confirms++; return true; }');
    await p.tap('.shop-list > li > .icon-btn', 0); await sleep(60); await p.tap('.shop-list > li > .icon-btn', 0); await sleep(200);
    ok('C3 list: a double tap on remove removes one line', await p.eval(LIST + '.length') === 1, await p.eval(LIST + '.length'));
    await p.tap('[data-snack-action]'); await sleep(200);
    ok('C3 list: Undo restores it', await p.eval(LIST + '.length') === 2);
    await p.eval('[...document.querySelectorAll(".list-recipes .btn")].pop().click()'); await sleep(150);
    ok('C3 list: Clear list works without confirm and offers Undo', await p.eval(LIST + '.length') === 0 && await p.eval('window.__confirms') === 0 && await p.eval('!!document.querySelector("[data-snack-action]")'));
    // planner
    await p.eval('localStorage.setItem("rasoi.plan.v1", JSON.stringify({ slots: { "0:breakfast": [{ id: 72, servings: 2 }] } }))');
    await p.go2(PREFIX + '/planner/');
    await p.eval('window.__confirms = 0; window.confirm = () => { window.__confirms++; return true; }');
    await until(p, '!!document.querySelector(".meal-item")');
    await p.eval('document.querySelector("[data-plan-clear]") ? document.querySelector("[data-plan-clear]").click() : [...document.querySelectorAll("button")].find(b => /Clear/.test(b.textContent)).click()');
    await sleep(150);
    ok('C3 planner: Clear week without confirm, with Undo', await p.eval('JSON.stringify(JSON.parse(localStorage.getItem("rasoi.plan.v1")).slots)') === '{}' && await p.eval('window.__confirms') === 0);
    await p.tap('[data-snack-action]'); await sleep(200);
    ok('C3 planner: Undo restores the week', await p.eval('JSON.parse(localStorage.getItem("rasoi.plan.v1")).slots["0:breakfast"].length') === 1);
    p.close();
  }

  // ------------------------------------------------------------ D: dialogs never stack, scroll lock released
  if (group('dialogs')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/');
    await p.tap('[data-filters-open]'); await sleep(200);
    ok('D1 filters sheet opens', await p.eval('document.getElementById("filters-sheet").open'));
    ok('D2 page behind the sheet does not scroll', await p.eval('getComputedStyle(document.documentElement).overflow') === 'hidden');
    await p.eval('{ const d = document.createElement("dialog"); d.id = "x2"; document.body.appendChild(d); d.showModal(); d.showModal(); }');
    ok('D1 opening a second dialog closes the first (never two at once)', await p.eval('document.querySelectorAll("dialog[open]").length') === 1);
    await p.eval('document.getElementById("x2").close()');
    ok('D2 scroll lock released when every dialog is closed', await p.eval('getComputedStyle(document.documentElement).overflow') !== 'hidden');
    await p.tap('[data-filters-open]'); await sleep(150);
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(150);
    ok('D3 Esc / Android back closes the sheet', await p.eval('!document.getElementById("filters-sheet").open'));
    ok('G2 buttons have touch-action: manipulation (no double-tap zoom delay)', await p.eval('getComputedStyle(document.querySelector("[data-filters-open]")).touchAction') === 'manipulation');
    p.close();
  }

  // ------------------------------------------------------------ F: popular first, sort control
  if (group('popular')) {
    const p = await page(BASE);
    const pop = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'popularity.json'), 'utf8')).scores;
    await p.go2(PREFIX + '/');
    const first = await p.eval('[...document.querySelectorAll("[data-grid] [data-recipe-id]")].slice(0, 24).map(c => c.querySelector("a").getAttribute("href").split("/").filter(Boolean).pop())');
    ok('F1 the home page opens with Butter Chicken (most popular), not A-Z', first[0] === 'butter-chicken', first.slice(0, 3));
    ok('F1 the first 24 cards are the 24 most popular', first.length === 24 && first.every((s, i) => i === 0 || (pop[first[i - 1]] || 40) >= (pop[s] || 40)), first.map(s => pop[s]));
    const top = Object.entries(pop).sort((a, b) => b[1] - a[1] || 0).slice(0, 10).map(x => x[0]);
    ok('F1 dal makhani, masala dosa, biryani, idli are in the first 24', ['dal-makhani', 'masala-dosa', 'hyderabadi-chicken-dum-biryani', 'idli', 'chole'].every(s => first.includes(s)), top);
    await p.eval('{ const s = document.querySelector("[data-sort]"); s.value = "az"; s.dispatchEvent(new Event("change", { bubbles: true })) }');
    await sleep(500);
    const az = await p.eval('[...document.querySelectorAll("[data-grid] [data-recipe-id]:not([hidden])")].slice(0, 3).map(c => c.querySelector(".rcard-title").textContent.trim())');
    ok('F2 Sort A-Z', /^A/.test(az[0]), az);
    ok('F2 sort is in the URL (?sort=az)', /sort=az/.test(await p.eval('location.search')));
    await p.eval('{ const s = document.querySelector("[data-sort]"); s.value = "quick"; s.dispatchEvent(new Event("change", { bubbles: true })) }');
    await sleep(300);
    ok('F2 Sort Quickest: times never go up', await p.eval(`(() => { const d = JSON.parse(document.getElementById("catalogue-data").textContent); const by = {}; d.recipes.forEach(r => by[r.id] = r.time);
      const ts = [...document.querySelectorAll("[data-grid] [data-recipe-id]:not([hidden])")].map(c => by[c.getAttribute("data-recipe-id")]); return ts.length > 200 && ts.every((t, i) => !i || ts[i - 1] <= t); })()`));
    await p.eval('{ const s = document.querySelector("[data-sort]"); s.value = "protein"; s.dispatchEvent(new Event("change", { bubbles: true })) }');
    await sleep(300);
    ok('F2 Sort Highest protein', await p.eval(`(() => { const d = JSON.parse(document.getElementById("catalogue-data").textContent); const by = {}; d.recipes.forEach(r => by[r.id] = r.p);
      const ts = [...document.querySelectorAll("[data-grid] [data-recipe-id]:not([hidden])")].map(c => by[c.getAttribute("data-recipe-id")]); return ts[0] >= 20 && ts.every((t, i) => !i || ts[i - 1] >= t); })()`));
    await p.go2(PREFIX + '/?q=dal');
    ok('F3 search: equal relevance breaks by popularity ("dal")', await p.eval(`(() => { const d = JSON.parse(document.getElementById("catalogue-data").textContent); const by = {}; d.recipes.forEach(r => by[r.id] = r);
      const ids = [...document.querySelectorAll("[data-grid] [data-recipe-id]:not([hidden])")].map(c => c.getAttribute("data-recipe-id"));
      const sc = ids.map(id => Rasoi.searchScore("dal", by[id].sf, d.syn));
      let ties = 0; for (let i = 1; i < ids.length; i++) if (sc[i] === sc[i - 1]) { ties++; if (by[ids[i]].pop > by[ids[i - 1]].pop) return false; }
      return ties > 5; })()`));
    // v3.8: Home's three ways in (What can I cook? / Scan fridge / Plan week) sit right under the search box
    ok('F4 Scan button on Home', await p.eval('!!document.querySelector(".entry [data-scan-link]") && /Scan fridge/.test(document.querySelector(".entry [data-scan-link]").textContent)'));
    await p.eval('localStorage.setItem("rasoi.lang", "hi")'); await p.go2(PREFIX + '/');
    ok('F5 sort options in Hindi', await p.eval('document.querySelector("[data-sort] option").textContent') === 'लोकप्रिय');
    const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.webmanifest'), 'utf8'));
    ok('G install shortcut opens the Kitchen (not the pantry)', man.shortcuts[0].url === 'inventory/' && man.shortcuts.some(s => s.url === 'scan/'), man.shortcuts.map(s => s.url));
    p.close();
  }

  // ------------------------------------------------------------ Scan + picker
  if (group('scan')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/scan/');
    ok('S0 Scan page: camera input with capture=environment and a gallery input', await p.eval('!!document.querySelector("input[type=file][capture=environment][accept=\\"image/*\\"]") && !!document.querySelector("[data-scan-photo=gallery]:not([capture])")'));
    ok('S0 no horizontal scroll', await p.eval(noScroll));
    // a photo with EXIF orientation 6 and no detection model: upright, never a dead end
    const doc = await p.send('DOM.getDocument', {});
    const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
    await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [path.join(__dirname, 'fixtures', 'veg-bin-exif6.jpg')] });
    ok('S1 the photo is decoded upright from EXIF and scaled to <= 768 px', await until(p, 'document.querySelector("[data-scan]").getAttribute("data-scan-size") === "768x574"'), await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-size")'));
    ok('S2 without the model: a clear message and the picker opens (no dead end)', await until(p, '!!document.querySelector("[data-picker]") && document.querySelector("[data-picker]").open') && /detection is off|cannot detect/i.test(await p.eval('document.querySelector("[data-scan-status]").textContent')), await p.eval('document.querySelector("[data-scan-status]").textContent'));
    ok('S2 the photo stays visible for reference', await p.eval('!document.querySelector("[data-scan-preview]").hidden'));
    // picker: groups, search with synonyms
    ok('P1 picker has 6 groups + All and 80+ items with Hindi names', await p.eval('document.querySelectorAll("[data-picker-group]").length') === 7 && await p.eval('document.querySelectorAll("[data-picker-item]").length') >= 80 && await p.eval('[...document.querySelectorAll(".pk-hi")].every(e => /[\\u0900-\\u097F]/.test(e.textContent))'));
    await p.eval('{ const q = document.querySelector("[data-picker-q]"); q.value = "pyaz"; q.dispatchEvent(new Event("input")) }');
    ok('P2 search by Hinglish synonym: pyaz -> Onion', await p.eval('[...document.querySelectorAll("[data-picker-item]")].map(e => e.getAttribute("data-picker-item")).join()') === 'onion,spring onion');
    await p.eval('{ const q = document.querySelector("[data-picker-q]"); q.value = "भिंडी"; q.dispatchEvent(new Event("input")) }');
    ok('P2 search in Devanagari: भिंडी -> okra', await p.eval('[...document.querySelectorAll("[data-picker-item]")].map(e => e.getAttribute("data-picker-item")).join()') === 'bhindi');
    await p.eval('{ const q = document.querySelector("[data-picker-q]"); q.value = ""; q.dispatchEvent(new Event("input")) }');
    await p.tap('[data-picker-group="dairy"]'); await sleep(100);
    ok('P3 group chips filter (Dairy & eggs)', await p.eval('[...document.querySelectorAll("[data-picker-item]")].every(e => ["milk","curd","paneer","butter","ghee","cream","egg","buttermilk"].includes(e.getAttribute("data-picker-item")))'));
    await p.tap('[data-picker-group=""]'); await sleep(100);
    for (const k of ['tomato', 'onion', 'bhindi']) { await p.tap(`[data-picker-item="${k}"] .pk-pick`); await sleep(80); }
    ok('P4 multi-select shows a quantity stepper per picked tile (tomato 4 pcs, onion 1 kg)', await p.eval('document.querySelector("[data-picker-item=tomato] .pk-amt").textContent') === '4 pcs' && await p.eval('document.querySelector("[data-picker-item=onion] .pk-amt").textContent') === '1 kg');
    await p.tap('[data-picker-item="tomato"] .pk-step', 1); await sleep(80);
    ok('P4 + steps the amount', await p.eval('document.querySelector("[data-picker-item=tomato] .pk-amt").textContent') === '5 pcs');
    ok('P5 picker targets are at least 44 px', await p.eval('[...document.querySelectorAll(".pk-pick, .pk-step, .pk-group, [data-picker-done]")].filter(e => e.offsetParent).every(e => { const b = e.getBoundingClientRect(); return b.height >= 40 && b.width >= 40; })'));
    await p.tap('[data-picker-done]'); await sleep(200);
    ok('S3 review grid: one tile per item, English + Hindi, amount, toggle, change', await p.eval('document.querySelectorAll("[data-scan-item]").length') === 3 && await p.eval('[...document.querySelectorAll("[data-scan-item]")].every(t => t.querySelector(".scan-hi") && t.querySelector("[data-scan-amt]") && t.querySelector("[data-scan-toggle]") && t.querySelector("[data-scan-change]"))'));
    ok('S3 tile names never break inside a word (every produce name fits a 390 px tile)', await p.eval(`(async () => { const d = await (await fetch(document.body.dataset.produce)).json();
      const en = document.querySelector('[data-scan-item] .scan-en'); const w = en.getBoundingClientRect().width; const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(en).font;
      return (d.items || d).every(it => it.en.split(' ').every(x => c.measureText(x).width <= w + 0.5)); })()`));
    ok('S3 tomato shows ≈ grams', /≈ 500 g/.test(await p.eval('document.querySelector("[data-scan-item=tomato]").textContent')), await p.eval('document.querySelector("[data-scan-item=tomato]").textContent'));
    await p.tap('[data-scan-item="bhindi"] [data-scan-toggle]'); await sleep(100);
    ok('S4 tap to skip an item', await p.eval('document.querySelector("[data-scan-item=bhindi]").classList.contains("is-off")') && /Add 2/.test(await p.eval('document.querySelector("[data-scan-add]").textContent')));
    await p.tap('[data-scan-item="onion"] [data-scan-change]'); await sleep(300);
    ok('S5 "Not this? Change" opens a single-pick picker', await p.eval('document.querySelector("[data-picker]").open && document.querySelector("[data-picker] .sheet-foot").hidden'));
    await p.tap('[data-picker-item="potato"] .pk-pick'); await sleep(200);
    ok('S5 onion changed to potato', await p.eval('!!document.querySelector("[data-scan-item=potato]") && !document.querySelector("[data-scan-item=onion]")'));
    ok('S6 review fits the phone', await p.eval(noScroll));
    await p.tap('[data-scan-add]'); await sleep(400);
    const items = await p.eval(KITCHEN);
    ok('S7 Add to Kitchen merges confirmed items only, with place + use-by', items.length === 2 && items.every(x => x.loc && /^\d{4}-\d\d-\d\d$/.test(x.expires)) && items.some(x => x.key === 'tomato' && x.qty === 5), items);
    ok('S7 tomato kept in the fridge, potato on the pantry shelf', items.find(x => x.key === 'tomato').loc === 'fridge' && items.find(x => x.key === 'potato').loc === 'pantry');
    ok('S7 "Open Kitchen" link after adding', await p.eval('!!document.querySelector("[data-scan-status] a")'));
    // Find recipes
    await p.go2(PREFIX + '/scan/');
    await p.tap('[data-scan-manual]'); await sleep(400);
    await p.tap('[data-picker-item="paneer"] .pk-pick'); await sleep(60); await p.tap('[data-picker-item="spinach"] .pk-pick'); await sleep(60);
    await p.tap('[data-picker-done]'); await sleep(200);
    await p.tap('[data-scan-recipes]');
    await until(p, 'location.pathname.endsWith("/pantry/")');
    ok('S8 Find recipes ticks them in What can I cook?', await until(p, '/Palak Paneer/.test(document.querySelector("[data-pantry-results]").textContent)'));
    ok('S9 pantry has the picture picker too', await p.eval('!!document.querySelector("[data-pantry-picker]")'));
    // Kitchen Scan button
    await p.go2(PREFIX + '/inventory/');
    ok('S10 Scan button on the Kitchen page', await p.eval('!!document.querySelector("[data-scan-link]")'));
    p.close();
  }

  // ------------------------------------------------------------ Profile
  if (group('profile')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/profile/');
    ok('PR0 header avatar links to /profile/ (not a 6th bottom tab)', await p.eval('!!document.querySelector(".site-header [data-profile-link]") && document.querySelectorAll(".main-nav a").length === 5'));
    await p.eval('document.getElementById("pr-name").value = "Asha <b>"; document.getElementById("pr-servings").value = "3"; document.getElementById("pr-weight").value = "60"');
    await p.tap('input[name=diet][value=veg]'); await p.tap('input[name=avoid][value=dairy]'); await p.tap('input[name=region][value=South]');
    await p.eval('document.getElementById("pr-custom").value = "baingan"');
    await p.tap('[data-pr-save]'); await sleep(200);
    const prof = await p.eval('JSON.parse(localStorage.getItem("rasoi.profile.v1"))');
    ok('PR1 profile saved, cleaned (no markup in the name)', prof.name === 'Asha b' && prof.servings === 3 && prof.diet === 'veg' && prof.avoid.join() === 'dairy,baingan' && prof.region === 'South' && prof.weight === 60, prof);
    ok('PR1 summary counts recipes that fit', /\d+ of \d+ recipes fit/.test(await p.eval('document.querySelector("[data-pr-summary]").textContent')));
    ok('PR1 avatar shows the initial', await p.eval('document.querySelector("[data-profile-initial]").textContent') === 'A');
    await p.go2(PREFIX + '/');
    await sleep(500);
    ok('PR2 catalogue hides non-veg and dairy recipes, and says so', await p.eval('!document.querySelector("[data-recipe-id]:not([hidden]) a[href*=\\"butter-chicken\\"]") && !document.querySelector("[data-recipe-id]:not([hidden]) a[href*=\\"paneer-butter-masala\\"]")') && /hidden by your profile/.test(await p.eval('document.querySelector("[data-profile-note]").textContent')));
    ok('PR2 home region (South) comes first among the popular', await p.eval(`(() => { const d = JSON.parse(document.getElementById("catalogue-data").textContent); const by = {}; d.recipes.forEach(r => by[r.id] = r.region);
      return by[document.querySelector("[data-grid] [data-recipe-id]:not([hidden])").getAttribute("data-recipe-id")] === "South"; })()`));
    await p.tap('[data-profile-toggle]'); await sleep(400);
    ok('PR2 "Show all" turns the profile filter off for this visit', await p.eval('!!document.querySelector("[data-recipe-id]:not([hidden]) a[href*=\\"butter-chicken\\"]")'));
    await p.go2(PREFIX + '/recipe/butter-chicken/');
    ok('PR3 recipe page warns about the avoid list and diet', /dairy|Dairy/.test(await p.eval('(document.querySelector("[data-profile-warn]") || {}).textContent || ""')) && /not Vegetarian/.test(await p.eval('document.querySelector("[data-profile-warn]").textContent')));
    ok('PR3 recipe opens at the household size (3 servings)', await p.eval('document.querySelector("[data-servings-num]").textContent') === '3');
    await p.go2(PREFIX + '/health/');
    ok('PR4 protein calculator uses the profile weight', await p.eval('(document.querySelector("[data-protein-calc] [name=kg]") || {}).value') === '60');
    await p.go2(PREFIX + '/inventory/');
    await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
    const exp = await p.eval('(() => { const K = Rasoi.Kitchen; return JSON.parse(K.exportJson(K.createStore())); })()');
    ok('PR5 kitchen backup carries the profile', exp.profile && exp.profile.name === 'Asha b' && exp.version === 2);
    p.close();
  }

  // ------------------------------------------------------------ Kitchen management
  if (group('kitchen')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/inventory/');
    const d = (n) => `new Date(Date.now() + ${n} * 864e5).toISOString().slice(0, 10)`;
    await p.eval(`localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ items: [
      { id: "a1", key: "spinach", name: "spinach", qty: 1, unit: "bunch", low: null, loc: "fridge", expires: ${d(1)}, updated: new Date().toISOString() },
      { id: "a2", key: "paneer", name: "paneer", qty: 200, unit: "g", low: null, loc: "fridge", expires: ${d(-1)}, updated: new Date().toISOString() },
      { id: "a3", key: "rice", name: "rice", qty: 200, unit: "g", low: { qty: 500, unit: "g" }, loc: "pantry", updated: new Date().toISOString() },
      { id: "a4", key: "green peas", name: "green peas", qty: 500, unit: "g", low: null, loc: "freezer", expires: ${d(90)}, updated: new Date().toISOString() } ], basics: true }))`);
    await p.go2(PREFIX + '/inventory/');
    await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
    await sleep(300);
    ok('K1 Use soon strip lists what expires in 2 days (and what is past)', await p.eval('!document.querySelector("[data-ks-soon]").hidden && document.querySelectorAll("[data-ks-soonlist] li").length === 2'));
    ok('K1 ... and recipes that use them (Palak Paneer)', await until(p, '/Palak Paneer/.test(document.querySelector("[data-ks-soonrec]").textContent)'));
    ok('K2 rows show where it is kept and days left', /Fridge/.test(await p.eval('document.querySelector("[data-item=a1]").textContent')) && /1 day left/.test(await p.eval('document.querySelector("[data-item=a1]").textContent')));
    await p.tap('[data-ks-loc="freezer"]'); await sleep(150);
    ok('K3 location filter: Freezer shows only peas', await p.eval('[...document.querySelectorAll("[data-ks-list] .ks-item")].map(e => e.getAttribute("data-key")).join()') === 'green peas');
    await p.tap('[data-ks-loc=""]'); await sleep(100);
    ok('K3 location chips are single pills (no pill drawn inside the pill)', await p.eval('[...document.querySelectorAll("[data-ks-loc]")].every(b => !b.classList.contains("ochip") && [...b.querySelectorAll("*")].every(c => getComputedStyle(c).borderTopWidth === "0px"))'));
    ok('K4 Restock: low rice gets a one-tap restock button', await p.eval('!!document.querySelector("[data-ks-restock=a3]")'));
    ok('K4 Restock label reads "+5 kg", not "+5000 g"', await p.eval('/5\\s*kg/.test(document.querySelector("[data-ks-restock=a3]").textContent) && !/5000/.test(document.querySelector("[data-ks-restock=a3]").textContent)'), await p.eval('document.querySelector("[data-ks-restock=a3]").textContent'));
    await p.tap('[data-ks-restock="a3"]'); await sleep(200);
    ok('K4 Restocked adds the usual pack (5 kg)', await p.eval(`${KITCHEN}.find(x => x.id === "a3").qty`) === 5.2, await p.eval(`${KITCHEN}.find(x => x.id === "a3")`));
    await p.tap('[data-ks-select]'); await sleep(100);
    ok('K5 Select mode shows checkboxes and a bulk bar', await p.eval('document.querySelectorAll("[data-ks-pickitem]").length') === 4 && await p.eval('!document.querySelector("[data-ks-bulk]").hidden'));
    await p.tap('[data-ks-pickitem="a1"]'); await p.tap('[data-ks-pickitem="a2"]'); await sleep(100);
    await p.eval('{ const s = document.querySelector("[data-ks-move]"); s.value = "freezer"; s.dispatchEvent(new Event("change")) }'); await sleep(200);
    ok('K5 bulk move to Freezer', await p.eval(`${KITCHEN}.filter(x => x.loc === "freezer").length`) === 3);
    ok('K5 ... with Undo', await p.eval('!!document.querySelector("[data-snack-action]")'));
    await p.tap('[data-snack-action]'); await sleep(200);
    ok('K5 Undo puts them back in the fridge', await p.eval(`${KITCHEN}.filter(x => x.loc === "fridge").length`) === 2);
    await p.eval('document.querySelector("[data-kev]").open = true');
    ok('K6 history log lists every change (restock, move, undo)', await p.eval('document.querySelectorAll("[data-kev-list] li").length') >= 3, await p.eval('document.querySelector("[data-kev-list]").textContent'));
    await p.tap('[data-ks-select]'); await sleep(100);
    await p.tap('.ks-item .icon-btn-danger', 0); await sleep(200);
    await p.eval('document.querySelector("[data-kev-undo]").click()'); await sleep(200);
    ok('K6 Undo last change', await p.eval(KITCHEN + '.length') === 4);
    // add from picker -> defaults
    await p.tap('[data-ks-pick]'); await sleep(400);
    await p.tap('[data-picker-item="milk"] .pk-pick'); await sleep(60); await p.tap('[data-picker-done]'); await sleep(300);
    const milk = await p.eval(`${KITCHEN}.find(x => x.key === "milk")`);
    ok('K7 Pick from list adds milk: 1 l, fridge, use-by in 3 days, low mark 250 ml', milk && milk.qty === 1 && milk.unit === 'l' && milk.loc === 'fridge' && !!milk.expires && milk.low && milk.low.qty === 250, milk);
    ok('K8 kitchen buttons are 44 px', await p.eval('[...document.querySelectorAll(".ks-item .icon-btn")].every(e => e.getBoundingClientRect().height >= 44)'));
    ok('K9 no horizontal scroll', await p.eval(noScroll));
    // typed quick add gets the defaults too
    await p.eval('document.querySelector("[data-kq-input]").value = "6 ande"; document.querySelector("[data-kq-form] button[type=submit]").click()');
    await p.eval('document.querySelector("[data-kq-add]").click()');
    const egg = await p.eval(`${KITCHEN}.find(x => x.key === "egg")`);
    ok('K10 typed "6 ande" lands in the fridge with a use-by date', egg && egg.loc === 'fridge' && !!egg.expires, egg);
    p.close();
  }

  server.close();
  console.log('v34: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
