// Kitchen inventory in the STATIC web app, in headless Chromium: quick add (typed and voice) -> preview -> add, the
// stock list, low stock -> shopping list, "I cooked this" -> deduct -> undo on the recipe page and in cook mode,
// "You have everything / Missing N" on cards, the "Can cook now" chip, the pantry's "use my kitchen", and the mic
// button when the browser has no speech recognition.
//   php tools/build_static.php && node tests/kitchen.browser.test.js [static-dir] [/rasoi-]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const noScroll = 'document.documentElement.scrollWidth <= innerWidth';
const USER = '1kg gobi, 1kg salt, 300gm chilli, 2 litre doodh, 12 ande, aadha kilo pyaz, 250 g paneer';
const items = 'JSON.parse(localStorage.getItem("rasoi.kitchen.v1") || "{\\"items\\":[]}").items';
const until = async (p, expr, ms = 4000) => { for (let i = 0; i < ms / 100; i++) { if (await p.eval(expr)) return true; await sleep(100); } return false; };

(async () => {
  if (!fs.existsSync(path.join(DIR, 'inventory', 'index.html'))) { console.error('No /inventory/ in ' + DIR + ': run php tools/build_static.php first'); process.exit(2); }
  const sw = fs.readFileSync(path.join(DIR, 'sw.js'), 'utf8');
  ok('service worker precaches /inventory/ and the kitchen scripts', sw.includes('"/rasoi-/inventory/"') && /kitchen\.js\?v=/.test(sw) && /inventory\.js\?v=/.test(sw) && /cooked\.js\?v=/.test(sw));
  const api = JSON.parse(fs.readFileSync(path.join(DIR, 'api', 'recipes.json'), 'utf8'));
  ok('api index carries unit weights and the kitchen table', api.units && api.units.salt && api.units.salt.tsp === 6 && api.kitchen && api.kitchen.pieces.onion === 150);

  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(BASE);

  // ---- page + nav
  await p.go(PREFIX + '/inventory/');
  await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
  ok('bottom nav: Kitchen tab is current and links to /inventory/', await p.eval('(() => { const a = document.querySelector(".main-nav a[aria-current=page]"); return !!a && a.getAttribute("href") === "/rasoi-/inventory/" && /Kitchen/.test(a.textContent); })()'));
  ok('empty kitchen says so', await p.eval('!document.querySelector("[data-ks-empty]").hidden'));
  ok('no horizontal scroll on /inventory/ (390px)', await p.eval(noScroll));

  // ---- quick add: the user's sentence
  await p.eval(`document.querySelector("[data-kq-input]").value = ${JSON.stringify(USER)}; document.querySelector("[data-kq-form] button[type=submit]").click()`);
  ok('preview lists 7 parsed lines', await p.eval('document.querySelectorAll("[data-kq-rows] .kq-row").length') === 7);
  ok('preview: gobi -> cauliflower, 1 kg', await p.eval('(() => { const r = document.querySelector("[data-kq-rows] .kq-row"); return /cauliflower/.test(r.textContent) && r.querySelector(".kq-qty").value === "1" && r.querySelector("select").value === "kg"; })()'));
  ok('preview: "chilli" asks which one (green chilli chosen)', await p.eval('(() => { const r = document.querySelectorAll("[data-kq-rows] .kq-row")[2]; return r.dataset.state === "check" && r.querySelector(".kq-name select").value === "green chilli"; })()'));
  ok('preview: 12 ande -> egg, 12 pcs', await p.eval('(() => { const r = document.querySelectorAll("[data-kq-rows] .kq-row")[4]; return /egg/.test(r.textContent) && r.querySelector(".kq-qty").value === "12" && r.querySelector(".kq-amt select").value === "pcs"; })()'));
  ok('preview fits the phone (no horizontal scroll)', await p.eval(noScroll));
  // edit a line and remove one before adding
  await p.eval('(() => { const r = document.querySelectorAll("[data-kq-rows] .kq-row")[6]; const q = r.querySelector(".kq-qty"); q.value = "200"; q.dispatchEvent(new Event("input")); })()');
  await p.eval('document.querySelectorAll("[data-kq-rows] .kq-row")[1].querySelector(".icon-btn").click()');
  ok('removing a preview line', await p.eval('document.querySelectorAll("[data-kq-rows] .kq-row").length') === 6);
  ok('add button counts the lines', /6/.test(await p.eval('document.querySelector("[data-kq-add]").textContent')));
  await p.eval('document.querySelector("[data-kq-add]").click()');
  ok('6 items saved to localStorage', await p.eval(items + '.length') === 6);
  ok('edited amount kept (paneer 200 g)', await p.eval(items + '.some(x => x.key === "paneer" && x.qty === 200 && x.unit === "g")'));
  ok('aadha kilo pyaz stored as 500 g', await p.eval(items + '.some(x => x.key === "onion" && x.qty === 500 && x.unit === "g")'));
  ok('stock list shows 6 rows', await p.eval('document.querySelectorAll("[data-ks-list] .ks-item").length') === 6);
  ok('preview closed, box cleared', await p.eval('document.querySelector("[data-kq-preview]").hidden && document.querySelector("[data-kq-input]").value === ""'));

  // merge with unit conversion
  await p.eval('document.querySelector("[data-kq-input]").value = "500 g gobi"; document.querySelector("[data-kq-form] button[type=submit]").click()');
  await p.eval('document.querySelector("[data-kq-add]").click()');
  ok('merge: 1 kg + 500 g gobi = 1.5 kg on one line', await p.eval(items + '.filter(x => x.key === "cauliflower").map(x => x.qty + x.unit).join()') === '1.5kg');

  // "dal" must be picked
  await p.eval('document.querySelector("[data-kq-input]").value = "1 kg dal"; document.querySelector("[data-kq-form] button[type=submit]").click()');
  ok('ambiguous "dal" is highlighted', await p.eval('document.querySelector("[data-kq-rows] .kq-row").dataset.state === "ask"'));
  await p.eval('document.querySelector("[data-kq-add]").click()');
  ok('… and cannot be added before picking', !(await p.eval('document.querySelector("[data-kq-error]").hidden')) && await p.eval(items + '.length') === 6);
  await p.eval('(() => { const s = document.querySelector("[data-kq-rows] .kq-name select"); s.value = "toor dal"; s.dispatchEvent(new Event("change")); document.querySelector("[data-kq-add]").click(); })()');
  ok('after picking toor dal it is added', await p.eval(items + '.some(x => x.key === "toor dal" && x.qty === 1)'));

  // steppers, search, edit low, delete
  const stepPaneer = '(() => { const li = document.querySelector("[data-ks-list] [data-key=paneer]"); li.querySelector(".ks-qty .icon-btn:last-child").click(); })()';
  await p.eval(stepPaneer);
  ok('+ adds 50 g to paneer', await p.eval(items + '.find(x => x.key === "paneer").qty') === 250);
  await p.eval('(() => { const s = document.querySelector("[data-ks-search]"); s.value = "egg"; s.dispatchEvent(new Event("input")); })()');
  ok('search narrows the list', await p.eval('document.querySelectorAll("[data-ks-list] .ks-item").length') === 1);
  await p.eval('(() => { const s = document.querySelector("[data-ks-search]"); s.value = ""; s.dispatchEvent(new Event("input")); })()');
  await p.eval('document.querySelector("[data-ks-list] [data-key=paneer] .ks-act .icon-btn").click()');
  await p.eval('(() => { const f = document.querySelector(".ks-edit"); const inputs = f.querySelectorAll("input"); inputs[1].value = "500"; f.querySelectorAll("select")[1].value = "g"; f.querySelector("button[type=submit]").click(); })()');
  ok('low-stock mark saved', await p.eval(items + '.find(x => x.key === "paneer").low.qty') === 500);
  ok('running-low section lists paneer', await p.eval('!document.querySelector("[data-ks-low]").hidden && /paneer/.test(document.querySelector("[data-ks-lowlist]").textContent)'));
  await p.eval('document.querySelector("[data-ks-lowadd]").click()');
  ok('low items -> shopping list', await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.some(i => i.id.startsWith("kitchen:") && i.key === "paneer")'));
  ok('list count badge updated', await p.eval('!document.querySelector("[data-list-count]").hidden'));

  // ---- recipe page: status, I cooked this -> deduct -> undo
  await p.eval(`(() => { const d = JSON.parse(localStorage.getItem("rasoi.kitchen.v1")); d.items.push({ id: "testaloo", key: "potato", name: "potato", qty: 2, unit: "kg", low: null, updated: new Date().toISOString() }); localStorage.setItem("rasoi.kitchen.v1", JSON.stringify(d)); })()`);
  await p.go(PREFIX + '/recipe/aloo-gobi/');
  ok('recipe: status line says what is missing', await until(p, '!document.querySelector("[data-kstatus]").hidden') && /Missing \d/.test(await p.eval('document.querySelector("[data-kstatus-text]").textContent')), await p.eval('document.querySelector("[data-kstatus-text]").textContent'));
  await p.eval('document.querySelector("[data-kmissing]").click()');
  ok('recipe: "Add missing to shopping list" adds the ginger', await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.some(i => i.key === "ginger")'));
  ok('recipe: "I cooked this" is shown', await p.eval('!document.querySelector("[data-cooked]").hidden'));
  await p.eval('document.querySelector("[data-cooked]").click()');
  ok('sheet opens as a modal dialog', await until(p, '(() => { const d = document.querySelector("[data-ksheet]"); return d && d.open; })()'));
  const line = k => `document.querySelector('[data-ksheet] .kd-line[data-key="${k}"]')`;
  ok('sheet: gobi head 600 g out of 1.5 kg', await p.eval(line('cauliflower') + '.querySelector("[data-kd-amount]").value') === '0.6' && /kg/.test(await p.eval(line('cauliflower') + '.querySelector(".kd-unit").textContent')));
  ok('sheet: 2 potatoes = 0.3 kg', await p.eval(line('potato') + '.querySelector("[data-kd-amount]").value') === '0.3');
  ok('sheet: 2 green chillies = 10 g of 300 g', await p.eval(line('green chilli') + '.querySelector("[data-kd-amount]").value') === '10');
  ok('sheet: ginger is "Not in your kitchen" and unticked', /Not in your kitchen/.test(await p.eval(line('ginger') + '.textContent')) && await p.eval(line('ginger') + '.querySelector("input").disabled'));
  ok('sheet: turmeric is an untracked basic', await p.eval(line('turmeric') + '.dataset.status') === 'assumed');
  ok('sheet: shortfall summary + add-missing button', await p.eval('!document.querySelector("[data-kd-short]").hidden && !document.querySelector("[data-kd-missing]").hidden'));
  ok('sheet: no horizontal scroll', await p.eval(noScroll));
  // untick the onion, then confirm
  await p.eval(`(() => { const b = ${line('onion')}.querySelector("input[type=checkbox]"); b.checked = false; b.dispatchEvent(new Event("change")); })()`);
  await p.eval('document.querySelector("[data-kd-confirm]").click()');
  ok('deducted: gobi 1.5 kg -> 900 g', await p.eval(items + '.find(x => x.key === "cauliflower").qty') === 900);
  ok('deducted: potatoes 2 kg -> 1.7 kg', await p.eval(items + '.find(x => x.key === "potato").qty') === 1.7);
  ok('unticked onion untouched', await p.eval(items + '.find(x => x.key === "onion").qty') === 500);
  ok('cook history logged with servings', await p.eval('JSON.parse(localStorage.getItem("rasoi.kitchen.log.v1"))[0].servings') === 4);
  ok('undo toast offered', await p.eval('!!document.querySelector("[data-kundo]")'));
  await p.eval('document.querySelector("[data-kundo]").click()');
  ok('undo: gobi back to 1.5 kg, potatoes to 2 kg', await p.eval(items + '.find(x => x.key === "cauliflower").qty') === 1.5 && await p.eval(items + '.find(x => x.key === "potato").qty') === 2);
  ok('log marks the entry undone', await p.eval('JSON.parse(localStorage.getItem("rasoi.kitchen.log.v1"))[0].undone') === true);
  // scaled: 8 servings
  await p.go(PREFIX + '/recipe/aloo-gobi/?servings=8');
  await p.eval('document.querySelector("[data-cooked]").click()');
  await until(p, '(() => { const d = document.querySelector("[data-ksheet]"); return d && d.open; })()');
  ok('scaled to 8: gobi 1.2 kg, potatoes 0.6 kg', await p.eval(line('cauliflower') + '.querySelector("[data-kd-amount]").value') === '1.2' && await p.eval(line('potato') + '.querySelector("[data-kd-amount]").value') === '0.6');
  // never below zero: ask for more than there is
  await p.eval(`(() => { const i = ${line('cauliflower')}.querySelector("[data-kd-amount]"); i.value = "99"; i.dispatchEvent(new Event("input")); document.querySelector("[data-kd-confirm]").click(); })()`);
  ok('never below zero', await p.eval(items + '.find(x => x.key === "cauliflower").qty') === 0);
  await p.eval('document.querySelector("[data-kundo]").click()');

  // ---- cook mode: Finished screen
  await p.go(PREFIX + '/cook/aloo-gobi/');
  ok('cook mode: "I cooked this" on the Finished screen', await p.eval('(() => { const b = document.querySelector(".cook-finish [data-cooked]"); return !!b && !b.hidden; })()'));
  await p.eval('document.querySelector(".cook-finish [data-cooked]").click()');
  ok('cook mode: the sheet opens', await until(p, '(() => { const d = document.querySelector("[data-ksheet]"); return d && d.open && d.querySelectorAll(".kd-line").length > 5; })()'));

  // ---- catalogue: card status + Can cook now
  await p.eval(`(() => { const d = JSON.parse(localStorage.getItem("rasoi.kitchen.v1")); ["ginger:200:g", "kashmiri chilli powder:100:g", "cumin:100:g", "amchur:100:g", "coriander leaves:200:g", "tomato:1:kg"].forEach((s, i) => { const [k, q, u] = s.split(":"); d.items.push({ id: "t" + i, key: k, name: k, qty: +q, unit: u, low: null, updated: new Date().toISOString() }); }); localStorage.setItem("rasoi.kitchen.v1", JSON.stringify(d)); })()`);
  await p.go(PREFIX + '/');
  ok('home: "Can cook now" chip in the quick chips', await p.eval('!!document.querySelector(".quick-chips .qchip[data-k=cook]")'));
  ok('home: cards say "You have everything" / "Missing N"', await until(p, 'document.querySelectorAll("[data-grid] .rcard [data-kst]").length > 10'));
  await p.eval('document.querySelector(".qchip[data-k=cook]").click()');
  await until(p, 'location.search.includes("cook=now")');
  await sleep(600);
  const shown = await p.eval('[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden).map(c => c.querySelector(".rcard-title").textContent.trim())');
  ok('Can cook now: aloo gobi is in, only "You have everything" cards are shown', shown.some(s => /Aloo Gobi/.test(s)) && await p.eval('[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden).every(c => c.querySelector("[data-kst].is-ok"))'), shown.slice(0, 8));
  ok('Can cook now: chip marked current + an active-filter chip', await p.eval('document.querySelector(".qchip[data-k=cook]").getAttribute("aria-current") === "true" && !!document.querySelector(".active-row .achip[data-k=cook]")'));
  ok('home: no horizontal scroll with the badges', await p.eval(noScroll));
  ok('home: card meta stays on one line ("3h 40m")', await p.eval('[...document.querySelectorAll(".rcard-time")].every(e => e.getBoundingClientRect().height < 30)'));

  // ---- pantry: use my kitchen
  await p.go(PREFIX + '/pantry/');
  await until(p, '/recipes ready/.test(document.querySelector("[data-pantry-count]").textContent)');
  await p.eval('document.querySelector("[data-pantry-kitchen]").click()');
  ok('pantry: "Use what\'s in my kitchen" ticks the stock', await p.eval('(() => { const h = JSON.parse(localStorage.getItem("rasoi.pantry.v1")).have; return h.includes("cauliflower") && h.includes("potato") && h.includes("paneer"); })()'));
  ok('pantry: Kitchen tab current on the pantry page', await p.eval('document.querySelector(".main-nav a[aria-current=page]").getAttribute("href") === "/rasoi-/inventory/"'));

  // ---- backup + clear
  await p.go(PREFIX + '/inventory/');
  await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
  ok('history lists the cooked recipe with Undo state', /Aloo Gobi/.test(await p.eval('document.querySelector("[data-kh-list]").textContent')));
  await p.eval('window.confirm = () => true; document.querySelector("[data-kb-clear]").click()');
  ok('clear all empties the kitchen and history', await p.eval(items + '.length') === 0 && await p.eval('JSON.parse(localStorage.getItem("rasoi.kitchen.log.v1")).length') === 0);
  p.close();

  // ---- voice: a fake SpeechRecognition (what Chrome on Android gives) and none at all
  const v = await openPage(BASE);
  await v.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__srStarted = null;
    window.webkitSpeechRecognition = window.SpeechRecognition = function () { const self = this;
      this.start = function () { window.__srStarted = self.lang; setTimeout(() => {
        self.onresult && self.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: '1 kg gobi 2 litre doodh 12 ande' }], { isFinal: true })] });
        self.onend && self.onend(); }, 50); };
      this.stop = function () { self.onend && self.onend(); }; };` });
  await v.go(PREFIX + '/inventory/');
  await until(v, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
  ok('voice: mic and language picker shown when speech recognition exists', await v.eval('!document.querySelector("[data-kq-voice]").hidden && document.querySelectorAll("[data-kq-lang] option").length === 2'));
  ok('voice: the Google-servers note is shown', await v.eval('!document.querySelector("[data-kq-note]").hidden && /Google/.test(document.querySelector("[data-kq-note]").textContent)'));
  await v.eval('(() => { const s = document.querySelector("[data-kq-lang]"); s.value = "hi-IN"; s.dispatchEvent(new Event("change")); document.querySelector("[data-kq-mic]").click(); })()');
  await until(v, 'document.querySelectorAll("[data-kq-rows] .kq-row").length === 3');
  ok('voice: recognition started in the chosen language (hi-IN)', await v.eval('window.__srStarted') === 'hi-IN');
  ok('voice: transcript without commas -> 3 preview lines', await v.eval('document.querySelectorAll("[data-kq-rows] .kq-row").length') === 3);
  v.close();

  const d = await openPage(BASE);
  await d.send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined });' });
  await d.go(PREFIX + '/inventory/');
  ok('no speech recognition: mic hidden, note shown', await d.eval('document.querySelector("[data-kq-voice]").hidden && !document.querySelector("[data-kq-nomic]").hidden'));
  ok('no speech recognition and no Whistle model: no on-device panel either', await d.eval('document.querySelector("[data-ai=dictate]").hidden'));
  await d.eval('document.querySelector("[data-kitchen]").dispatchEvent(new CustomEvent("rasoi:transcript", { detail: "aadha kilo pyaz" }))');
  await until(d, 'document.querySelectorAll("[data-kq-rows] .kq-row").length === 1');
  ok('a transcript from the on-device fallback lands in the box', await d.eval('document.querySelector("[data-kq-input]").value') === 'aadha kilo pyaz');
  // Hindi UI
  await d.eval('localStorage.setItem("rasoi.lang", "hi")');
  await d.go(PREFIX + '/inventory/');
  ok('Hindi: रसोई भंडार heading and nav', await d.eval('/रसोई भंडार/.test(document.querySelector("h1").innerText) && /रसोई भंडार/.test(document.querySelector(".main-nav a[aria-current=page]").innerText)'));
  d.close();

  server.close();
  console.log(passed + ' kitchen browser checks passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
