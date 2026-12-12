// v3.7.0 at 390x844 with touch emulation, coarse pointer and real touch taps:
//   planner: dish picker sheet (search over all dishes, Hindi, typos, chips, recent/saved first, Android back),
//   "Fill my week" (profile diet, no repeats, Kitchen + use-soon), shuffle / swap / lock per meal, servings stepper,
//   "Add week to shopping list" minus the Kitchen, copy last week / clear, Hindi, 44 px targets, offline;
//   home: the first recipe card shows above the fold; pantry: one compact link to /scan/ instead of the scan panel.
//   php tools/build_static.php && node tests/v370.browser.test.js [static-dir] [/rasoi-] [group]
// groups: picker, fill, list, week, hindi, touch, home, pantry, offline; default all.
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (process.env.V) console.log('  ' + (cond ? 'ok ' : 'NO ') + name); if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); } };
const until = async (p, expr, ms = 5000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };
const API = JSON.parse(fs.readFileSync(path.join(DIR, 'api', 'recipes.json'), 'utf8')), BY = {};
API.recipes.forEach(r => { BY[r.id] = r; });
const DEV = /[\u0900-\u097F]/;

async function page(BASE, opts = {}) {
  const p = await openPage(BASE);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }] });
  let pre = '';
  if (opts.lang) pre += `try{localStorage.setItem('rasoi.lang','${opts.lang}')}catch(e){}`;
  if (opts.seed) pre += `try{if(!sessionStorage.getItem('__seeded')){sessionStorage.setItem('__seeded','1');${opts.seed}}}catch(e){}`;
  if (pre) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: pre });
  p.go2 = (u, w = 390) => p.go(u, w, 844);
  p.tap = async (sel, idx = 0) => {
    const find = `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[${idx}]`;
    // v3.8: a control inside a closed "⋯" menu or collapsible section takes one more real tap, on its summary, first
    const shut = await p.eval(`(() => { const e = ${find}; const d = e && !e.matches('summary') && e.closest('details:not([open])'); if (!d) return false; d.querySelector(':scope > summary').setAttribute('data-test-open', ''); return true; })()`);
    if (shut) { await p.tap('[data-test-open]'); await p.eval('(document.querySelector("[data-test-open]") || document.body).removeAttribute("data-test-open"); 1'); }
    const r = await p.eval(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: 'center' }); return 1; })()`);
    if (!r) return false;
    await sleep(350);
    const c = await p.eval(`(() => { const e = ${find}; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    return true;
  };
  p.type = async text => { await p.send('Input.insertText', { text }); await sleep(250); };
  p.key = async (key, code, vk, text) => {
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, text });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); await sleep(300);
  };
  p.plan = () => p.eval('JSON.parse(localStorage.getItem("rasoi.plan.v1") || "{\\"slots\\":{}}")');
  p.ready = () => until(p, '!!document.querySelector("[data-plan-fill]") && !document.querySelector("[data-plan-fill]").disabled', 8000);
  p.sheetOpen = () => p.eval('!!document.querySelector("dialog[data-pick-sheet][open]")');
  p.rows = () => p.eval('[...document.querySelectorAll("[data-pick-list] .pick-row")].filter(e => e.getClientRects().length).map(e => ({ id: +e.dataset.id, t: e.innerText.replace(/\\s+/g, " ").trim(), diet: e.dataset.diet, time: +e.dataset.time, region: e.dataset.region, sec: (e.closest("[data-sec]") || {}).dataset ? e.closest("[data-sec]").dataset.sec : "" }))');
  return p;
}
const allIds = plan => Object.keys(plan.slots || {}).reduce((a, k) => a.concat(plan.slots[k].map(e => e.id)), []);
const small = sel => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && !e.closest('[hidden]'))
  .map(e => { const b = e.getBoundingClientRect(); return [(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30), Math.round(b.width), Math.round(b.height)]; }).filter(x => x[1] < 44 || x[2] < 44)`;

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const run = g => !ONLY || ONLY === g;

  // ---------------------------------------------------------------- P: dish picker sheet
  if (run('picker')) {
    const p = await page(BASE, { seed: 'localStorage.setItem("rasoi.saved.v1", JSON.stringify([4]));' });
    await p.go2(PREFIX + '/planner/'); await p.ready();
    ok('P0 every meal has an "Add dish" button, no free-text box or datalist', await p.eval('document.querySelectorAll("[data-week] .meal-pick").length === 21 && !document.querySelector("[data-week] input[list]") && !document.querySelector("datalist#plan-recipes")'));
    await p.tap('[data-week] .meal-pick', 1);   // Monday lunch
    ok('P1 tapping it opens the picker sheet', await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")'));
    ok('P1 the sheet says which meal', /Mon/.test(await p.eval('document.querySelector("[data-pick-title]").textContent')) && /Lunch/i.test(await p.eval('document.querySelector("[data-pick-title]").textContent')), await p.eval('document.querySelector("[data-pick-title]").textContent'));
    ok('P1 the search box has focus', await p.eval('document.activeElement === document.querySelector("[data-pick-q]")'));
    let rows = await p.rows();
    ok('P2 empty search: saved dishes first, then dishes for this meal', rows.length > 20 && rows[0].id === 4 && rows[0].sec === 'saved', rows.slice(0, 3));
    ok('P2 ... and the list covers every dish', await p.eval('+document.querySelector("[data-pick-count]").dataset.n') === API.recipes.length, await p.eval('document.querySelector("[data-pick-count]").textContent'));
    await p.type('rajma');
    rows = await p.rows();
    ok('P3 "rajma" -> Rajma Masala first', rows[0] && rows[0].id === 5, rows.slice(0, 3));
    await p.tap('[data-pick-list] .pick-row', 0);
    let plan = await p.plan();
    ok('P3 tapping a dish plans it and closes the sheet', plan.slots['0:lunch'] && plan.slots['0:lunch'][0].id === 5 && !(await p.sheetOpen()), plan);
    ok('P3 ... the dish shows in Monday lunch', /Rajma Masala/.test(await p.eval('document.querySelector("[data-slot=\'0:lunch\'] .meal-dish").textContent')));
    // Hindi, typo and Hinglish queries
    await p.tap('[data-week] .meal-pick', 2);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    for (const [q, re] of [['राजमा', /Rajma Masala|राजमा मसाला/], ['biryni', /Biryani|बिरयानी/], ['panner', /Paneer|पनीर/], ['aloo', /Aloo|आलू/]]) {
      await p.eval('(() => { const i = document.querySelector("[data-pick-q]"); i.value = ""; i.focus(); i.dispatchEvent(new Event("input", { bubbles: true })); })()'); await sleep(100);
      await p.type(q);
      rows = await p.rows();
      ok(`P4 "${q}" finds it`, rows.length && re.test(rows[0].t), rows.slice(0, 2));
    }
    ok('P4 recently planned dish listed first when the search is empty', await (async () => {
      await p.eval('(() => { const i = document.querySelector("[data-pick-q]"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); })()'); await sleep(200);
      const r = await p.rows(); return r[0] && r[0].id === 5 && r[0].sec === 'recent';
    })(), (await p.rows()).slice(0, 2));
    // filter chips
    await p.tap('[data-pick-sheet] .pchip[data-pf="veg"]');
    rows = await p.rows();
    ok('P5 Veg chip: only veg dishes', rows.length > 50 && rows.every(r => r.diet === 'veg'), rows.filter(r => r.diet !== 'veg').slice(0, 2));
    await p.tap('[data-pick-sheet] .pchip[data-pf="quick"]');
    rows = await p.rows();
    ok('P5 Quick chip: 30 minutes or less', rows.length > 5 && rows.every(r => r.time > 0 && r.time <= 30), rows.filter(r => !(r.time <= 30)).slice(0, 2));
    await p.tap('[data-pick-sheet] .pchip[data-pf="quick"]');
    await p.tap('[data-pick-sheet] .pchip[data-pf="region:South"]');
    rows = await p.rows();
    ok('P5 region chip: South only', rows.length > 5 && rows.every(r => r.region === 'South' && r.diet === 'veg'), rows.slice(0, 2));
    ok('P5 chips say they are on', await p.eval('[...document.querySelectorAll("[data-pick-sheet] .pchip[aria-pressed=true]")].map(c => c.dataset.pf).sort().join()') === 'region:South,veg');
    // typing + Enter keeps working (fuzzy fallback) and respects the chips
    await p.eval('(() => { const i = document.querySelector("[data-pick-q]"); i.value = ""; i.focus(); i.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await p.type('dosa'); await p.key('Enter', 'Enter', 13, '\r');
    plan = await p.plan();
    ok('P6 Enter in the search plans the top match', plan.slots['0:dinner'] && /Dosa/.test(BY[plan.slots['0:dinner'][0].id].title) && !(await p.sheetOpen()), plan.slots['0:dinner']);
    // Android back
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    const href = await p.eval('location.href');
    await p.key('Escape', 'Escape', 27);
    ok('P7 Android back (close request) closes the sheet and stays on the planner', !(await p.sheetOpen()) && await p.eval('location.href') === href);
    ok('P7 ... and nothing was planned', !(await p.plan()).slots['0:breakfast']);
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    await p.tap('[data-pick-close]');
    ok('P7 the close button closes it too', !(await p.sheetOpen()));
    ok('P7 the page behind is not scrolled by the sheet (locked while open)', await p.eval('getComputedStyle(document.documentElement).overflow !== "hidden" && getComputedStyle(document.body).overflow !== "hidden"'));
    p.close();
  }

  // ---------------------------------------------------------------- F: Fill my week, shuffle, swap, lock, servings
  if (run('fill')) {
    const soon = new Date(Date.now() + 864e5); const ymd = soon.getFullYear() + '-' + String(soon.getMonth() + 1).padStart(2, '0') + '-' + String(soon.getDate()).padStart(2, '0');
    const p = await page(BASE, { seed: `localStorage.setItem("rasoi.profile.v1", JSON.stringify({ diet: "veg", servings: 3 }));
      localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ basics: true, items: [{ id: "a1", key: "spinach", name: "spinach", qty: 500, unit: "g", expires: "${ymd}", loc: "fridge", updated: new Date().toISOString() }] }));` });
    await p.go2(PREFIX + '/planner/'); await p.ready();
    ok('F0 Fill my week button', /Fill my week/.test(await p.eval('(document.querySelector("[data-plan-fill]") || {}).textContent || ""')));
    await p.tap('[data-plan-fill]');
    let plan = await p.plan(), ids = allIds(plan);
    ok('F1 fills all 21 meals', ids.length === 21 && await p.eval('document.querySelectorAll("[data-week] .meal-item").length') === 21, ids.length);
    ok('F1 no dish twice', new Set(ids).size === 21);
    ok('F1 veg profile: every dish is veg', ids.every(id => BY[id].diet === 'veg'), ids.filter(id => BY[id].diet !== 'veg').map(id => BY[id].title));
    ok('F1 breakfast dishes at breakfast', [0, 1, 2, 3, 4, 5, 6].every(d => BY[plan.slots[d + ':breakfast'][0].id].category === 'breakfast'));
    ok('F1 servings from the profile (3)', Object.keys(plan.slots).every(k => plan.slots[k][0].servings === 3));
    ok('F1 regions mixed', new Set(ids.map(id => BY[id].region)).size >= 4);
    const today = (new Date().getDay() + 6) % 7, near = [today, (today + 1) % 7].reduce((a, d) => a.concat([plan.slots[d + ':lunch'][0].id, plan.slots[d + ':dinner'][0].id]), []);
    ok('F1 spinach (use by tomorrow) is used today or tomorrow', near.some(id => BY[id].ing.some(x => x[5] === 'spinach')), near.map(id => BY[id].title));
    ok('F1 an Undo is offered', await p.eval('!!document.querySelector("[data-snack-action]")'));
    await p.tap('[data-snack-action]');
    ok('F2 Undo empties the week again', allIds(await p.plan()).length === 0);
    await p.tap('[data-plan-fill]');
    plan = await p.plan();
    ok('F3 when the week is full the button shuffles instead', /Shuffle/.test(await p.eval('document.querySelector("[data-plan-fill]").textContent')));
    // shuffle one meal
    const k = '2:lunch', was = plan.slots[k][0].id;
    await p.tap(`[data-slot="${k}"] .meal-shuffle`);
    plan = await p.plan();
    ok('F4 shuffle one meal: another dish, still no repeats', plan.slots[k][0].id !== was && new Set(allIds(plan)).size === 21, [was, plan.slots[k][0].id]);
    // lock
    await p.tap(`[data-slot="${k}"] .meal-lock`);
    plan = await p.plan();
    ok('F5 lock: stored and shown as pressed', plan.slots[k][0].lock === true && await p.eval(`document.querySelector('[data-slot="${k}"] .meal-lock').getAttribute('aria-pressed')`) === 'true');
    const locked = plan.slots[k][0].id, before = JSON.stringify(plan.slots);
    await p.tap('[data-plan-fill]');
    plan = await p.plan();
    const changed = Object.keys(plan.slots).filter(s => JSON.parse(before)[s][0].id !== plan.slots[s][0].id).length;
    ok('F5 shuffle week keeps the locked meal and changes the rest', plan.slots[k][0].id === locked && changed >= 12, changed);
    ok('F5 the locked meal has no shuffle button', await p.eval(`!document.querySelector('[data-slot="${k}"] .meal-shuffle') || document.querySelector('[data-slot="${k}"] .meal-shuffle').disabled`));
    // swap through the picker
    const k2 = '5:dinner';
    await p.tap(`[data-slot="${k2}"] .meal-swap`);
    ok('F6 swap opens the picker for that meal', await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")') && /Swap|Sat/.test(await p.eval('document.querySelector("[data-pick-title]").textContent')), await p.eval('document.querySelector("[data-pick-title]").textContent'));
    await p.type('kadhi');
    await p.tap('[data-pick-list] .pick-row', 0);
    plan = await p.plan();
    ok('F6 the meal now has the picked dish (replaced, not added)', plan.slots[k2].length === 1 && /Kadhi/.test(BY[plan.slots[k2][0].id].title) && plan.slots[k2][0].servings === 3, plan.slots[k2]);
    // servings stepper
    await p.tap(`[data-slot="${k2}"] [data-serv="1"]`); await p.tap(`[data-slot="${k2}"] [data-serv="1"]`);
    plan = await p.plan();
    ok('F7 servings + twice -> 5', plan.slots[k2][0].servings === 5, plan.slots[k2]);
    await p.tap(`[data-slot="${k2}"] [data-serv="-1"]`);
    ok('F7 servings - -> 4, shown in the row', (await p.plan()).slots[k2][0].servings === 4 && /\b4\b/.test(await p.eval(`document.querySelector('[data-slot="${k2}"] .meal-serv-q').textContent`)));
    // remove
    await p.tap(`[data-slot="${k2}"] .meal-remove`);
    ok('F8 remove with Undo', !(await p.plan()).slots[k2] && await p.eval('!!document.querySelector("[data-snack-action]")'));
    p.close();
  }

  // ---------------------------------------------------------------- L: week -> shopping list minus the Kitchen
  if (run('list')) {
    const p = await page(BASE, { seed: `localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ basics: true, items: [{ id: "a1", key: "rajma", name: "rajma", qty: 1, unit: "kg", updated: new Date().toISOString() }, { id: "a2", key: "tomato", name: "tomato", qty: 12, unit: "pcs", updated: new Date().toISOString() }] }));
      localStorage.setItem("rasoi.plan.v1", JSON.stringify({ slots: { "0:lunch": [{ id: 5, servings: 4 }], "3:dinner": [{ id: 5, servings: 4 }] } }));` });
    await p.go2(PREFIX + '/planner/'); await p.ready();
    ok('L0 button reads "Add week to shopping list"', /Add week to shopping list/.test(await p.eval('document.querySelector("[data-plan-list]").textContent')));
    await p.tap('[data-plan-list]');
    await until(p, 'location.pathname.endsWith("/list/")');
    await until(p, 'document.querySelectorAll(".shop-item").length > 0');
    const items = await p.eval('[...document.querySelectorAll(".shop-item .shop-name")].map(e => e.childNodes[0].textContent.trim())');
    ok('L1 opens the shopping list', items.length > 3, items);
    ok('L1 rajma and tomatoes are in the Kitchen, so not on the list', !items.some(n => /Rajma|Tomato/.test(n)), items);
    const onion = await p.eval('[...document.querySelectorAll(".shop-item")].map(e => e.innerText.replace(/\\s+/g, " ")).find(t => /Onion/.test(t)) || ""');
    ok('L1 onions from both meals merged (2 + 2)', /^\s*4\b/.test(onion), onion);
    ok('L1 the list says what the Kitchen covered', /Kitchen/.test(await p.eval('(document.querySelector("[data-toast]") || {}).textContent || ""')), await p.eval('(document.querySelector("[data-toast]") || {}).textContent || ""'));
    p.close();
  }

  // ---------------------------------------------------------------- W: new week, copy last week, clear
  if (run('week')) {
    const p = await page(BASE, { seed: 'localStorage.setItem("rasoi.plan.v1", JSON.stringify({ week: "2026-01-05", slots: { "0:lunch": [{ id: 5, servings: 4 }], "4:dinner": [{ id: 3, servings: 2 }] } }));' });
    await p.go2(PREFIX + '/planner/'); await p.ready();
    ok('W1 a new week starts empty', allIds(await p.plan()).length === 0 && await p.eval('document.querySelectorAll("[data-week] .meal-item").length') === 0);
    ok('W1 "Copy last week" is offered', await p.eval('(() => { const b = document.querySelector("[data-plan-copy]"); return !!b && b.getClientRects().length > 0 && !b.disabled; })()'));
    await p.tap('[data-plan-copy]');
    let plan = await p.plan();
    ok('W2 copy last week brings both meals back', plan.slots['0:lunch'][0].id === 5 && plan.slots['4:dinner'][0].id === 3 && plan.slots['4:dinner'][0].servings === 2, plan.slots);
    await p.tap('[data-plan-clear]');
    ok('W3 Clear week empties it (with Undo) and can still copy last week', allIds(await p.plan()).length === 0 && await p.eval('!!document.querySelector("[data-snack-action]") && !document.querySelector("[data-plan-copy]").hidden'));
    await p.tap('[data-snack-action]');
    ok('W3 Undo puts it back', allIds(await p.plan()).length === 2);
    p.close();
  }

  // ---------------------------------------------------------------- H: Hindi
  if (run('hindi')) {
    const p = await page(BASE, { lang: 'hi', seed: 'localStorage.setItem("rasoi.plan.v1", JSON.stringify({ week: "2026-01-05", slots: { "0:lunch": [{ id: 5, servings: 4 }] } }));' });
    await p.go2(PREFIX + '/planner/'); await p.ready();
    const ui = await p.eval('[...document.querySelectorAll(".planner .intro, .planner [data-plan-tools], .planner [data-plan-summary], .planner .day-jump, [data-week]")].map(e => e.innerText).join("\\n")');
    const eng = ui.split('\n').filter(l => /[A-Za-z]{3,}/.test(l));
    ok('H1 planner page has no English UI text in Hindi', DEV.test(ui) && eng.length === 0, eng.slice(0, 6));
    await p.tap('[data-plan-copy]');
    ok('H1 copy last week works in Hindi', allIds(await p.plan()).length === 1);
    ok('H1 planned dish in Hindi', /राजमा/.test(await p.eval('document.querySelector("[data-slot=\'0:lunch\'] .meal-dish").textContent')));
    const labels = await p.eval('[...document.querySelectorAll("[data-week] button")].map(b => b.getAttribute("aria-label") || b.textContent).filter(t => /[A-Za-z]{3,}/.test(t.replace(/Rajma Masala/g, "")))');
    ok('H1 button labels (aria) in Hindi', labels.length === 0, labels.slice(0, 4));
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    const sheet = await p.eval('(() => { const d = document.querySelector("[data-pick-sheet]"); return { title: d.querySelector("[data-pick-title]").textContent, ph: d.querySelector("[data-pick-q]").placeholder, chips: [...d.querySelectorAll(".pchip")].map(c => c.textContent.trim()), secs: [...d.querySelectorAll(".pick-sec")].map(h => h.textContent), first: (d.querySelector(".pick-row .pick-name") || {}).textContent || "" }; })()');
    ok('H2 picker title, search hint, chips and sections in Hindi', DEV.test(sheet.title) && DEV.test(sheet.ph) && sheet.chips.length >= 7 && sheet.chips.every(c => DEV.test(c) && !/[A-Za-z]{3,}/.test(c)) && sheet.secs.every(s => DEV.test(s)), sheet);
    ok('H2 dish names in Hindi first', DEV.test(sheet.first), sheet.first);
    await p.type('dal');
    ok('H3 Latin typing still finds dishes in Hindi mode', (await p.rows()).length > 0);
    await p.key('Escape', 'Escape', 27);   // Esc in a search box with text clears it first (browser default) ...
    if (await p.sheetOpen()) await p.key('Escape', 'Escape', 27);   // ... the next one closes the sheet
    ok('H3 Esc closes the sheet', !(await p.sheetOpen()));
    await p.tap('[data-plan-fill]');
    ok('H4 Fill my week in Hindi fills the week', allIds(await p.plan()).length === 21, [allIds(await p.plan()).length, await p.sheetOpen(), await p.eval('document.activeElement.outerHTML.slice(0,120)')]);
    ok('H4 the snackbar is in Hindi', DEV.test(await p.eval('(document.querySelector("[data-toast]") || {}).textContent || ""')), await p.eval('(document.querySelector("[data-toast]") || {}).textContent || ""'));
    ok('H5 no horizontal scroll (Hindi, 390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
    p.close();
  }

  // ---------------------------------------------------------------- T: 44 px targets, overflow
  if (run('touch')) {
    for (const lang of ['en', 'hi']) for (const w of [360, 390]) {
      const p = await page(BASE, { lang, seed: 'localStorage.setItem("rasoi.plan.v1", JSON.stringify({ slots: { "0:lunch": [{ id: 9, servings: 4 }], "0:dinner": [{ id: 5, servings: 12, lock: true }] } }));' });
      await p.go2(PREFIX + '/planner/', w); await p.ready();
      const s1 = await p.eval(small('.planner button, .planner a.btn, .planner .day-jump a, .planner .meal-dish'));
      ok(`T1 ${lang} ${w}: every planner control is at least 44x44`, s1.length === 0, s1.slice(0, 6));
      ok(`T1 ${lang} ${w}: no horizontal scroll`, await p.eval(`document.documentElement.scrollWidth <= innerWidth && innerWidth === ${w}`));
      await p.tap('[data-week] .meal-pick', 0);
      await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
      const s2 = await p.eval(small('[data-pick-sheet] button, [data-pick-sheet] input'));
      ok(`T2 ${lang} ${w}: picker controls and rows at least 44 px`, s2.length === 0, s2.slice(0, 6));
      ok(`T2 ${lang} ${w}: picker fits the screen`, await p.eval('(() => { const d = document.querySelector("[data-pick-sheet]"); const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && d.scrollWidth <= d.clientWidth + 1; })()'));
      p.close();
    }
  }

  // ---------------------------------------------------------------- O: offline
  if (run('offline')) {
    const srv = staticServer(DIR, PREFIX);
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const B2 = 'http://127.0.0.1:' + srv.address().port;
    const p = await page(B2);
    await p.go2(PREFIX + '/planner/'); await p.ready();
    ok('O0 service worker controls the planner', await until(p, 'navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller)', 8000) || (await p.reload(), await until(p, '!!navigator.serviceWorker.controller', 4000)));
    await sleep(1500);   // let the precache finish
    await new Promise(r => { srv.close(r); if (srv.closeAllConnections) srv.closeAllConnections(); });
    await p.reload(); await p.ready();
    ok('O1 planner opens offline', await p.eval('document.querySelectorAll("[data-week] .meal-pick").length') === 21);
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    await p.type('idli');
    ok('O2 picker searches offline', (await p.rows()).some(r => /Idli/.test(r.t)));
    await p.tap('[data-pick-list] .pick-row', 0);
    await p.tap('[data-plan-fill]');
    ok('O3 Fill my week works offline and is saved', allIds(await p.plan()).length === 21);
    p.close();
  }

  // ---------------------------------------------------------------- B: home hero is short enough to show the first card (v3.8: three entry tiles)
  if (run('home')) {
    for (const lang of ['en', 'hi']) for (const w of [360, 390]) {
      const p = await page(BASE, { lang });
      await p.go2(PREFIX + '/', w);
      const m = await p.eval(`(() => { const c = document.querySelector('[data-grid] [data-recipe-id]'), b = document.querySelector('.bnav'); const cr = c.getBoundingClientRect();
        const t = c.querySelector('.rcard-title, h2, h3'); const tr = t.getBoundingClientRect(); const fold = b && b.getClientRects().length ? b.getBoundingClientRect().top : innerHeight;
        const acts = [...document.querySelectorAll('nav.entry a.entry-card')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 20), Math.round(r.bottom), Math.round(r.height)]; });
        return { card: Math.round(cr.top), titleBottom: Math.round(tr.bottom), fold: Math.round(fold), acts, sw: document.documentElement.scrollWidth, iw: innerWidth }; })()`);
      ok(`B1 ${lang} ${w}: the first recipe card and its title are above the fold`, m.titleBottom <= m.fold && m.card < m.fold - 120, m);
      // v3.8: the hero's buttons became three entry tiles (cook / scan / plan), all above the fold
      ok(`B1 ${lang} ${w}: three entry tiles (cook, scan, plan) on top, 44 px, above the fold`, m.acts.length === 3 && m.acts.every(a => a[2] >= 44 && a[1] <= m.fold) && m.acts.some(a => /Scan|स्कैन/.test(a[0])), m.acts);
      ok(`B1 ${lang} ${w}: no horizontal scroll (the page is exactly the screen wide)`, m.sw <= m.iw && m.iw === w, m);
      p.close();
    }
  }

  // ---------------------------------------------------------------- C: pantry has one compact Scan link, no second scanner
  if (run('pantry')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/pantry/');
    await until(p, '!/Loading|लोड/.test(document.querySelector("[data-pantry-count]").textContent)');
    const m = await p.eval(`(() => { const links = [...document.querySelectorAll('main a[href*="/scan/"]')].filter(e => e.getClientRects().length);
      const r = links[0] && links[0].getBoundingClientRect();
      return { panel: !!document.querySelector('[data-ai=fridge], .ai-panel'), links: links.length, h: r && Math.round(r.height), w: r && Math.round(r.width), text: links[0] && links[0].textContent.trim(),
        scripts: [...document.scripts].map(s => s.src).filter(s => /ai(-core)?\\.js/.test(s)) }; })()`);
    ok('C1 no scan panel on the pantry page', !m.panel, m);
    ok('C1 exactly one compact link to /scan/ (44 px)', m.links === 1 && m.h >= 44 && m.h <= 60 && m.w >= 44, m);
    ok('C1 no on-device AI scripts loaded on the pantry page', m.scripts.length === 0, m.scripts);
    await p.tap('main a[href*="/scan/"]');
    ok('C2 it opens /scan/ (asking to come back to the pantry)', await until(p, 'location.pathname.endsWith("/scan/")') && /then=pantry/.test(await p.eval('location.search')), await p.eval('location.href'));
    p.close();
  }

  server.close();
  console.log(`v370-browser${ONLY ? ' ' + ONLY : ''}: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
