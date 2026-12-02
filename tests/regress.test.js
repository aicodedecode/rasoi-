// Regression tests for the bugs fixed after the 2026-12-02 audit (work/AUDIT.md: B1–B21, D1–D8, UX items),
// run against the STATIC web app in headless Chromium. Each check names the audit item it guards.
//   php tools/build_static.php && node tests/regress.test.js [static-dir] [/rasoi-]
'use strict';
const path = require('path');
const { staticServer, openPage, swOffline, contrast, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const T = [];
const test = (name, fn) => T.push([name, fn]);

// ------------------------------------------------------------------ B1 / B17 / B18 quantities
test('quantities', async (p) => {
  await p.go(PREFIX + '/recipe/chawal-ki-kheer/');
  const sugar = await p.eval('[...document.querySelectorAll(".ing")].map(li => li.innerText).find(t => /Sugar/.test(t)) || ""');
  ok('B1 kheer sugar stays ⅓ cup after JS repaint', /⅓ cup/.test(sugar), sugar);
  await p.go(PREFIX + '/cook/chawal-ki-kheer/');
  ok('B1 cook mode keeps ⅓ cup', await p.eval('[...document.querySelectorAll(".mise li")].some(li => /⅓ cup/.test(li.innerText))'));
  await p.go(PREFIX + '/recipe/butter-chicken/?servings=1');
  const hing = await p.eval('[...document.querySelectorAll(".ing")].map(li => li.innerText)');
  ok('B17 no "¼" for whole spices / no ¼ floor', !hing.some(t => /¼\s*Green cardamom|¼\s*Bay/.test(t)), hing.slice(0, 4));
  await p.go(PREFIX + '/recipe/butter-chicken/?servings=8');
  ok('B18 step text follows servings (8)', await p.eval('document.querySelector("[data-step-text=\\"0\\"]").textContent.includes("2 tsp chilli powder")'),
    await p.eval('document.querySelector("[data-step-text=\\"0\\"]").textContent'));
  await p.go(PREFIX + '/cook/butter-chicken/?servings=8');
  ok('B18 cook step text follows servings', await p.eval('document.querySelector(".cook-text").textContent.includes("2 tsp chilli powder")'));
  ok('B18 cook checklist for 8', await p.eval('document.querySelector("[data-cook-servings]").textContent === "8"'));
});

// ------------------------------------------------------------------ B3 / B4 / B13 / U4 pantry
const pantry = async (p, have, basics = true) => {
  await p.eval(`localStorage.setItem("rasoi.pantry.v1", JSON.stringify({have: ${JSON.stringify(have)}, basics: ${basics}}))`);
  await p.go(PREFIX + '/pantry/');
  for (let i = 0; i < 30 && !(await p.eval('document.querySelectorAll(".match").length')); i++) await sleep(100);
};
const matchOf = (title) => `([...document.querySelectorAll(".match")].find(m => m.querySelector(".match-title").textContent.includes(${JSON.stringify(title)})) || {innerText: ""}).innerText`;
test('pantry', async (p) => {
  await p.go(PREFIX + '/pantry/');
  await pantry(p, ['chicken']);
  const xa = await p.eval(matchOf('Xacuti'));
  ok('B3 xacuti lists star anise AND nutmeg as missing', /Star anise/.test(xa) && /Nutmeg/.test(xa), xa.slice(0, 200));
  await pantry(p, ['besan']);
  const dh = await p.eval(matchOf('Dhokla'));
  ok('B4 Eno shows as missing for khaman dhokla (basics on)', /Eno/.test(dh), dh.slice(0, 200));
  await pantry(p, ['cooked rice']);
  const lr = await p.eval(matchOf('Lemon Rice'));
  ok('B4 lemon rice: peanuts missing, oil is a basic (not peanuts)', /Peanuts/.test(lr) && !/\bOil\b/.test(lr), lr.slice(0, 200));
  await pantry(p, ['chicken', 'onion', 'tomato', 'curd']);
  const order = await p.eval('[...document.querySelectorAll(".match-title")].map(a => a.textContent)');
  ok('U4 butter chicken ranks above mishti doi', order.findIndex(t => /Butter Chicken/.test(t)) < order.findIndex(t => /Mishti Doi/.test(t)) || order.findIndex(t => /Mishti Doi/.test(t)) === -1, order.slice(0, 6));
  ok('U4 a chicken dish comes first', /Chicken|Murgh/.test(order[0]), order.slice(0, 3));
  await pantry(p, []);
  for (const [typed, key] of [['aloo', 'potato'], ['dahi', 'curd'], ['haldi', 'turmeric'], ['jeera', 'cumin'], ['mirch', 'green chilli'], ['chillies', 'green chilli'], ['dhaniya', 'coriander leaves'], ['tamatr', 'tomato']]) {
    await p.eval(`document.querySelector("#pantry-input").value = ${JSON.stringify(typed)}; document.querySelector("[data-pantry-add] button").click()`);
    ok('B13 pantry understands "' + typed + '"', await p.eval(`JSON.parse(localStorage.getItem("rasoi.pantry.v1")).have.includes(${JSON.stringify(key)})`));
  }
});

// ------------------------------------------------------------------ B5–B8, U3 shopping list
const listLines = 'JSON.parse(localStorage.getItem("rasoi.list.v1") || "{\\"items\\":[]}").items';
const shopText = (name) => `([...document.querySelectorAll(".shop-item")].filter(li => li.querySelector(".shop-name").firstChild.textContent.trim().startsWith(${JSON.stringify(name)})).map(li => li.innerText.split("\\n")[0]))`;
test('list', async (p) => {
  await p.go(PREFIX + '/recipe/rasgulla/');
  await p.click('[data-add-all]');
  ok('B7 Add all leaves water off the list', !(await p.eval(listLines + '.some(i => /\\bwater\\b|ice cubes/i.test(i.name))')), await p.eval(listLines + '.map(i => i.name)'));
  await p.eval('localStorage.clear()');
  await p.go(PREFIX + '/recipe/pav-bhaji/');
  await p.eval('document.querySelector("[data-have-toggle]").click()');
  ok('U3 "I have it" tick does not add to the list', (await p.eval(listLines + '.length')) === 0);
  ok('U3 have tick is shown as had', await p.eval('document.querySelector(".ing").classList.contains("is-have")'));
  await p.eval('document.querySelectorAll("[data-list-toggle]")[1].click()');
  ok('U3 the separate List button adds to the list', (await p.eval(listLines + '.length')) === 1 && await p.eval('document.querySelectorAll("[data-list-toggle]")[1].getAttribute("aria-pressed")') === 'true');
  await p.click('[data-add-all]');
  ok('U3 Add the rest skips what you have', (await p.eval(listLines + '.length')) === 13, await p.eval(listLines + '.length'));
  // B6 unit-aware merge
  await p.eval('localStorage.clear()');
  for (const slug of ['butter-chicken', 'dal-makhani']) { await p.go(PREFIX + '/recipe/' + slug + '/'); await p.click('[data-add-all]'); }
  await p.go(PREFIX + '/list/');
  const km = await p.eval(shopText('Kasuri methi'));
  ok('B6 kasuri methi tbsp + tsp is one line', km.length === 1, km);
  // B5 tick resets when the amount goes up
  await p.eval('[...document.querySelectorAll(".shop-item")].find(li => /^Salt/.test(li.querySelector(".shop-name").textContent)).querySelector("input").click()');
  ok('B5 salt ticked', await p.eval('[...document.querySelectorAll(".shop-item.is-got")].some(li => /^Salt/.test(li.querySelector(".shop-name").textContent))'));
  await p.go(PREFIX + '/recipe/chole/'); await p.click('[data-add-all]');
  await p.go(PREFIX + '/list/');
  ok('B5 more salt needed → no longer ticked', !(await p.eval('[...document.querySelectorAll(".shop-item.is-got")].some(li => /^Salt/.test(li.querySelector(".shop-name").textContent))')));
  // B8 planner + manual add of the same recipe
  await p.eval('localStorage.clear()');
  await p.go(PREFIX + '/recipe/butter-chicken/?servings=6');
  await p.click('[data-add-all]');
  await p.eval('localStorage.setItem("rasoi.plan.v1", JSON.stringify({slots: {"0:dinner": [{id: 1, servings: 6}], "3:dinner": [{id: 1, servings: 6}]}}))');
  await p.go(PREFIX + '/planner/');
  await sleep(500);
  await p.click('[data-plan-list]');
  await sleep(900);
  const chicken = await p.eval(shopText('Boneless chicken'));
  ok('B8 chicken counted once per planned meal (2 × 750 g), not plus the manual add', chicken.length === 1 && /1½ kg|1500 g/.test(chicken[0]), chicken);
  const chip = await p.eval('document.querySelector(".list-recipes .chip a").textContent');
  ok('B8 chip sums servings over meals', /12/.test(chip) && /2/.test(chip), chip);
});

(async () => {
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  for (const [name, fn] of T) {
    if (only && !only.test(name)) continue;
    const p = await openPage(BASE, { dark: /dark/.test(name) });
    try { await fn(p, BASE); } catch (e) { failed++; console.error('FAIL: ' + name + ' threw', e.message); }
    p.close();
  }
  server.close();
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
