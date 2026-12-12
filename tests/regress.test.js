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

// ------------------------------------------------------------------ B9 / B20 / B21 / B12 cook mode
test('cook', async (p) => {
  // A fake Notification API, installed before every page script, records what would be shown.
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__notes = []; window.Notification = function (title, o) { window.__notes.push(title + ": " + (o && o.body)); }; Notification.permission = "granted"; Notification.requestPermission = function () { return Promise.resolve("granted"); }; if (self.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = function (title, o) { window.__notes.push(title + ": " + (o && o.body)); return Promise.resolve(); };' });
  await p.go(PREFIX + '/cook/kanda-poha/');
  await p.click('[data-cook-next]');
  await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-toggle]\') ? document.querySelector(\'[data-screen="1"] [data-timer-toggle]\').click() : [...document.querySelectorAll("[data-timer-toggle]")][0].click()');
  await sleep(400);
  ok('B21 timer start announced in a live region', /timer started/.test(await p.eval('document.querySelector("[data-timer-live]").textContent')) && await p.eval('document.querySelector("[data-timer-live]").getAttribute("aria-live")') === 'assertive');
  const stored = await p.eval('localStorage.getItem("rasoi.timers.v1")');
  ok('B9 running timer stored with an end time', /"end":\d{13}/.test(stored || ''), stored);
  const before = await p.eval('[...document.querySelectorAll("[data-timer]")].find(e => e.classList.contains("is-running")).querySelector("[data-timer-read]").textContent');
  // v3.4: leaving or reloading stops timers unless the cook keeps them running in the background
  await p.eval('document.querySelector("[data-timer-keep]").click()');
  await p.reload();
  await sleep(1300);
  const after = await p.eval('(() => { const e = [...document.querySelectorAll("[data-timer]")].find(e => e.classList.contains("is-running")); return e ? e.querySelector("[data-timer-read]").textContent : null; })()');
  ok('B9 a timer kept running in the background survives a reload and keeps counting down', after !== null && after < before, [before, after]);
  await p.eval('document.querySelector("[data-cook-next]").click()');
  await sleep(400);
  ok('B21 pill is a button that names the step', await p.eval('(() => { const b = document.querySelector("[data-running-timers] button:not([hidden])"); return !!b && /Step \\d/.test(b.textContent) && /Go to step/.test(b.getAttribute("aria-label")); })()'));
  const target = await p.eval('document.querySelector("[data-running-timers] button:not([hidden])").textContent.match(/\\d+/)[0]');
  await p.eval('document.querySelector("[data-running-timers] button:not([hidden])").click()');
  ok('B21 pill jumps back to its step', await p.eval('location.hash') === '#step-' + target, await p.eval('location.hash'));
  // Finished while away: end time in the past → done, announced, notified
  await p.eval('(() => { const all = JSON.parse(localStorage.getItem("rasoi.timers.v1")); const s = Object.keys(all)[0]; const st = Object.keys(all[s])[0]; all[s][st] = {end: Date.now() - 5000}; localStorage.setItem("rasoi.timers.v1", JSON.stringify(all)); })()');
  await p.reload();
  await sleep(600);
  ok('B9 a timer that ended while away shows as done', await p.eval('!!document.querySelector("[data-timer].is-done")'));
  ok('B9 Notification shown when allowed', await p.eval('window.__notes.some(n => /finished while you were away/.test(n))'), await p.eval('window.__notes'));
  ok('B20 cook quantities never wrap', await p.eval('[...document.querySelectorAll(".mise .ing-qty")].every(q => getComputedStyle(q).whiteSpace === "nowrap")'));
  // Hindi cook UI
  await p.eval('localStorage.setItem("rasoi.lang", "hi")');
  await p.go(PREFIX + '/cook/kanda-poha/');
  ok('B12 cook mode in Hindi: position label', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'तैयारी', await p.eval('document.querySelector("[data-cook-pos]").textContent'));
  ok('B12 cook mode in Hindi: next button + heading', await p.eval('document.querySelector("[data-next-label]").textContent === "पकाना शुरू करें" && document.querySelector("#s0-title").innerText.trim() === "सब सामान तैयार करें"'));
  await p.click('[data-cook-next]');
  ok('B12 cook mode in Hindi: step + timer button', await p.eval('/क़दम 1/.test(document.querySelector("[data-cook-pos]").textContent) && [...document.querySelectorAll("[data-timer-toggle]")].every(b => b.textContent === "टाइमर शुरू करें")'), await p.eval('document.querySelector("[data-cook-pos]").textContent + " | " + [...document.querySelectorAll("[data-timer-toggle]")].map(b => b.textContent).join()'));
});

// ------------------------------------------------------------------ B2 / B10 / U12 offline
test('offline', async (p, BASE) => {
  await p.go(PREFIX + '/recipe/chole/');
  ok('service worker active', await p.eval('Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(r => setTimeout(() => r(false), 6000))])'));
  await p.go(PREFIX + '/recipe/chole/');
  await sleep(1500);
  ok('B10 pages cache name is not tied to the deploy version', await p.eval('caches.keys().then(k => k.includes("rasoi-pages"))'), await p.eval('caches.keys()'));
  ok('B2 cook mode cached after opening the recipe', await p.eval('caches.open("rasoi-pages").then(c => c.keys()).then(k => k.some(r => /\\/cook\\/chole\\//.test(r.url)))'));
  await p.go(PREFIX + '/');
  await p.eval('window.Rasoi.showAllCards && window.Rasoi.showAllCards()');
  await p.eval('document.querySelector(".rcard[data-recipe-id] .save-btn[data-warm*=\'/recipe/rasgulla/\']").click()');
  await sleep(1500);
  ok('U12 saving a recipe keeps it for offline reading', await p.eval('caches.open("rasoi-pages").then(c => c.keys()).then(k => k.some(r => /\\/recipe\\/rasgulla\\//.test(r.url)) && k.some(r => /\\/cook\\/rasgulla\\//.test(r.url)))'));
  const state = {};
  await p.send('Network.enable');
  await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  ok('worker offline', await swOffline(true, state));
  await p.go(PREFIX + '/cook/chole/?servings=6');
  ok('B2 Start cooking works offline for an opened recipe', await p.eval('!!document.querySelector("[data-cook]") && !document.body.innerText.includes("You are offline")'), await p.eval('document.title'));
  ok('B2 offline cook mode rescales to ?servings=6', await p.eval('document.querySelector("[data-cook-servings]").textContent === "6"'));
  await p.go(PREFIX + '/recipe/rasgulla/');
  ok('U12 saved recipe opens offline', await p.eval('document.querySelector("h1") && /Rasgulla/.test(document.querySelector("h1").innerText)'));
  await p.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await swOffline(false, state);
});

// ------------------------------------------------------------------ B11 / B12 / B16 / U13 Hindi
test('hindi', async (p) => {
  await p.go(PREFIX + '/');
  const btn = await p.eval('(() => { const b = document.querySelector("[data-lang-toggle]"); return { label: b.getAttribute("aria-label"), text: b.innerText.trim() }; })()');
  ok('B16 language button: accessible name contains its visible text', !btn.label || btn.label.includes(btn.text), btn);
  ok('B16 visible "हिंदी" is marked lang="hi"', await p.eval('[...document.querySelectorAll("[data-lang-toggle] [lang=hi]")].some(e => e.offsetParent && e.textContent.trim() === "हिंदी")'));
  ok('B11 headings fall back to the Devanagari face', /Hind/.test(await p.eval('getComputedStyle(document.querySelector("h1")).fontFamily')));
  await p.eval('localStorage.setItem("rasoi.lang", "hi")');
  await p.go(PREFIX + '/');
  // v3.8: cards show time only; the servings line moved to the recipe page's one quiet line (checked below)
  ok('U13 card time is in Hindi ("मिनट" / "घं")', await p.eval('/मिनट|घं/.test(document.querySelector(".rcard-time").innerText) && !/min\\b|\\dh\\b/.test(document.querySelector(".rcard-time").innerText)'), await p.eval('document.querySelector(".rcard-time").innerText'));
  // v3.6: recipe text is now Hindi in Hindi mode (was English marked lang="en"); the visible copy must be marked lang="hi"
  ok('B16 card title shows Hindi, marked lang="hi", in Hindi mode', await p.eval('(() => { const s = [...document.querySelector(".rcard-title").querySelectorAll("[data-l]")].find(e => e.getClientRects().length); return !!s && s.getAttribute("lang") === "hi" && /[\\u0900-\\u097F]/.test(s.textContent); })()'));
  await p.go(PREFIX + '/recipe/masala-chai/');
  ok('U13 the recipe line says "N लोगों के लिए", not "परोसें N"', await p.eval('document.querySelector(".recipe-line").innerText.includes("लोगों के लिए") && !document.querySelector(".recipe-line").innerText.includes("परोसें")'), await p.eval('document.querySelector(".recipe-line").innerText'));
  ok('B16 steps show Hindi, marked lang="hi"', await p.eval('[...document.querySelectorAll(".steps [data-step-text]")].every(p => { const s = [...p.querySelectorAll("[data-l]")].find(e => e.getClientRects().length); return s && s.getAttribute("lang") === "hi"; })'));
  ok('B12 Save button in Hindi', await p.eval('document.querySelector(".recipe-actions [data-save-label]").textContent') === 'सहेजें');
  await p.go(PREFIX + '/recipe/shikanji/');
  ok('B12 "No cooking" is translated', !(await p.eval('document.querySelector(".facts").innerText.includes("No cooking")')), await p.eval('document.querySelector(".facts").innerText'));
  // planner
  await p.eval('localStorage.setItem("rasoi.plan.v1", JSON.stringify({slots: {"0:dinner": [{id: 1, servings: 4}]}}))');
  await p.go(PREFIX + '/planner/');
  await sleep(500);
  ok('B11 planner day names carry lang="hi"', await p.eval('[...document.querySelectorAll(".day-name")].every(h => h.lang === "hi")'));
  ok('B12 planner summary in Hindi', /[\u0900-\u097F]/.test(await p.eval('document.querySelector("[data-plan-summary]").textContent')) && !/planned this week/.test(await p.eval('document.querySelector("[data-plan-summary]").textContent')), await p.eval('document.querySelector("[data-plan-summary]").textContent'));
  ok('B12 planner "+ Add dish" button in Hindi', !/dish/i.test(await p.eval('document.querySelector(".meal-pick").getAttribute("aria-label")')) && /[\u0900-\u097F]/.test(await p.eval('document.querySelector(".meal-pick").getAttribute("aria-label")')));
  // pantry
  await p.eval('localStorage.setItem("rasoi.pantry.v1", JSON.stringify({have: ["chicken"], basics: true}))');
  await p.go(PREFIX + '/pantry/');
  for (let i = 0; i < 30 && !(await p.eval('document.querySelectorAll(".match").length')); i++) await sleep(100);
  ok('B11 pantry match titles carry lang="hi"', await p.eval('[...document.querySelectorAll(".match-title")].slice(0, 5).every(a => a.lang === "hi" || !/[\u0900-\u097F]/.test(a.textContent))'));
  const pantryText = await p.eval('document.querySelector("[data-pantry-results]").innerText + " " + document.querySelector("[data-pantry-count]").textContent');
  ok('B12 pantry results have no English chrome', !/Missing|Add missing|recipes use|non-veg|\bveg\b| min\b/.test(pantryText), pantryText.slice(0, 200));
  // list
  await p.eval('localStorage.setItem("rasoi.list.v1", JSON.stringify({items: [{id: "1:1", recipeId: 1, recipeTitle: "Butter Chicken", name: "Butter", key: "butter", qty: 2, unit: "tbsp", servings: 4}], got: {}}))');
  await p.go(PREFIX + '/list/');
  const listText = await p.eval('document.querySelector("main").innerText');
  ok('B12 list chrome in Hindi', !/in the basket|Recipes on this list|\bBuy\b|serves|Clear the whole list/.test(listText), listText.slice(0, 200));
});

// ------------------------------------------------------------------ B14 search
test('search', async (p) => {
  const titles = async (q) => { await p.go(PREFIX + '/?q=' + encodeURIComponent(q)); return p.eval('[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden && !c.closest("[hidden]")).map(c => c.querySelector(".rcard-title").textContent)'); };
  ok('B14 "butter paneer" finds Paneer Butter Masala', (await titles('butter paneer')).some(t => /Paneer Butter Masala/.test(t)));
  ok('B14 "biriyani" finds biryani', (await titles('biriyani')).some(t => /Biryani/.test(t)));
  ok('B14 "alu" finds aloo dishes', (await titles('alu')).filter(t => /Aloo/.test(t)).length >= 3);
  ok('B14 "gobi" finds cauliflower dishes', (await titles('gobi')).length >= 1);
  ok('B14 "jain" searches tags (29 Jain recipes)', (await titles('jain')).length >= 29, (await titles('jain')).length);
  ok('B14 nonsense finds nothing', (await titles('zzzznotadish')).length === 0);
});

// ------------------------------------------------------------------ U1 / D4 passive time
test('time', async (p) => {
  await p.go(PREFIX + '/?time=120');
  const quick = await p.eval('[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden).map(c => c.querySelector(".rcard-title").textContent)');
  ok('U1 "Under 2 hours" leaves out dishes that soak or ferment overnight', !quick.some(t => /Masala Dosa|Idli(?! Podi)|Rajma|Chole|Biryani/.test(t)), quick.filter(t => /Dosa|Idli|Rajma|Chole|Biryani/.test(t)));
  await p.go(PREFIX + '/');
  await p.eval('window.Rasoi.showAllCards && window.Rasoi.showAllCards()');
  // v3.8: cards carry no secondary badges; the total time on the card includes the soak/ferment, and the recipe page
  // opens with a "Make ahead" section
  ok('U1 card time includes the overnight soak', await p.eval('/\\d+h/.test([...document.querySelectorAll(".rcard")].find(c => /Masala Dosa/.test(c.textContent)).querySelector(".rcard-time").innerText)'));
  await p.go(PREFIX + '/recipe/masala-dosa/');
  ok('U1 the recipe page flags planning ahead ("Make ahead")', await p.eval('(() => { const f = document.querySelector("details.fold[data-fold=ahead]"); return !!f && /Make ahead/.test(f.querySelector("summary").innerText) && /Plan ahead/.test(f.textContent); })()'));
  await p.eval('document.querySelectorAll("details.fold").forEach(d => { d.open = true; })');
  const ld = await p.eval('JSON.parse(document.querySelector(\'script[type="application/ld+json"]\').textContent)');
  ok('D4 JSON-LD totalTime includes soaking and fermenting', /^PT1[3-9]H/.test(ld.totalTime), ld.totalTime);
  ok('D4 facts show the soak/ferment time', /soak/i.test(await p.eval('document.querySelector(".facts").innerText')), await p.eval('document.querySelector(".facts").innerText'));
});

// ------------------------------------------------------------------ B15 dark contrast, U8 tablet
test('dark contrast', async (p) => {
  await p.go(PREFIX + '/recipe/chole/');
  await p.eval('localStorage.setItem("rasoi.saved.v1", "[" + document.querySelector(".recipe-actions [data-save]").getAttribute("data-save") + "]")');
  await p.go(PREFIX + '/recipe/chole/');
  ok('B15 Saved button is pressed', await p.eval('document.querySelector(".recipe-actions [data-save]").getAttribute("aria-pressed")') === 'true');
  const c = await p.eval('(() => { const b = document.querySelector(".recipe-actions [data-save]"); const s = getComputedStyle(b); return [s.color, s.backgroundColor]; })()');
  ok('B15 dark mode: pressed Saved button text ≥ 4.5:1', contrast(c[0], c[1]) >= 4.5, [c, contrast(c[0], c[1]).toFixed(2)]);
  const e = await p.eval('(() => { const d = document.createElement("p"); d.className = "field-error"; d.textContent = "x"; document.querySelector("main").appendChild(d); return [getComputedStyle(d).color, getComputedStyle(document.body).backgroundColor]; })()');
  ok('B15 dark mode: error text on paper ≥ 4.5:1', contrast(e[0], e[1]) >= 4.5, [e, contrast(e[0], e[1]).toFixed(2)]);
});
test('tablet', async (p) => {
  await p.go(PREFIX + '/recipe/butter-chicken/', 768, 1024);
  const top = await p.eval('Math.round(document.querySelector(".ingredients").getBoundingClientRect().top + scrollY)');
  ok('U8 tablet (768px): ingredients start in the first screen, above 600px', top < 600, top);
  ok('U8 no horizontal overflow at 768', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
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
