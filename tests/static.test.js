// End-to-end checks of the STATIC edition (tools/build_static.php) in headless Chromium, over the Chrome
// DevTools Protocol (Node 22+, no npm packages). It serves the build itself, the way GitHub Pages does
// (under a sub-path, folder index.html, 301 to the trailing slash, 404.html for unknown paths), and stops
// that server half-way to test offline reading for real.
//   php tools/build_static.php                 # -> ./static, base /rasoi-
//   chromium --headless --remote-debugging-port=9222 about:blank &
//   node tests/static.test.js [static-dir] [/rasoi-]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const N = require('../tools/recipes.json').recipes.length;   // recipe count (count-agnostic checks)
const ALL = require('../tools/recipes.json').recipes;
const NE = ALL.filter(r => r.region === 'North-East').length, JAIN = ALL.filter(r => r.tags.split(',').includes('jain')).length;
const plural = n => n + (n === 1 ? ' recipe match' : ' recipes match');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- a GitHub-Pages-like static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.wav': 'audio/wav' };
function serve(req, res) {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  const notFound = () => { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); res.end(fs.readFileSync(path.join(DIR, '404.html'))); };
  if (!p.startsWith(PREFIX + '/') && p !== PREFIX) return notFound();
  let rel = p.slice(PREFIX.length) || '/';
  let file = path.join(DIR, rel);
  if (!file.startsWith(DIR)) return notFound();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!rel.endsWith('/')) { res.writeHead(301, { Location: p + '/' + u.search }); return res.end(); }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file)) return notFound();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
  res.end(fs.readFileSync(file));
}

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

async function open(BASE) {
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
    async go(p, w = 390, h = 900) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      await send('Page.navigate', { url: BASE + p });
      for (let i = 0; i < 80; i++) { await sleep(100); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(200);
      await page.eval('window.Rasoi && window.Rasoi.cardsReady ? window.Rasoi.cardsReady.then(() => 1, () => 1) : 1');   // catalogue cards fetched for a filtered URL
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || 'eval error: ' + expr.slice(0, 80));
      return r.result.result.value;
    },
    send,
    click: sel => page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`),
    close: () => { ws.close(); t.browser.close(); },
  };
  return page;
}

const noScroll = 'document.documentElement.scrollWidth <= innerWidth';
const visibleCards = '[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden && !c.closest("[hidden]"))';
const countText = 'document.querySelector("[data-results-count] [data-l=en]") ? document.querySelector("[data-results-count] [data-l=en]").textContent : document.querySelector("[data-results-count]").textContent';

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR + ': run php tools/build_static.php first'); process.exit(2); }
  const server = http.createServer(serve);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const BASE = ORIGIN + PREFIX;

  // ---- files, without a browser
  const sitemap = fs.readFileSync(path.join(DIR, 'sitemap.xml'), 'utf8');
  const nRecipes = fs.readdirSync(path.join(DIR, 'recipe')).filter(d => fs.existsSync(path.join(DIR, 'recipe', d, 'index.html'))).length;
  ok('sitemap lists home, health, pantry, planner, credits + every recipe', (sitemap.match(/<url>/g) || []).length === 5 + nRecipes && sitemap.includes('/rasoi-/credits/') && sitemap.includes('/rasoi-/health/'));
  ok('sitemap uses the GitHub Pages base', sitemap.includes('<loc>https://aicodedecode.github.io/rasoi-/recipe/butter-chicken/</loc>'));
  const recipesDirs = fs.readdirSync(path.join(DIR, 'recipe')).filter(d => fs.existsSync(path.join(DIR, 'recipe', d, 'index.html')));
  ok(N + ' pre-rendered recipe pages', recipesDirs.length === N, recipesDirs.length);
  ok(N + ' cook-mode pages', fs.readdirSync(path.join(DIR, 'cook')).length === N);
  const exp = JSON.parse(fs.readFileSync(path.join(DIR, 'data', 'recipes.json'), 'utf8'));
  ok('JSON export has all recipes', exp.recipes.length === N && exp.count === N);
  const pb = exp.recipes.find(r => r.slug === 'pav-bhaji');
  ok('export carries ingredients, steps, timers, nutrition, tags, Hindi, swaps, similar, SVG',
    pb && pb.ingredients.length > 5 && pb.steps.some(s => s.timer_seconds > 0) && pb.nutrition_per_serving.kcal > 0 && pb.tags.length > 0 &&
    pb.title_hi && pb.similar.length === 4 && /<svg/.test(pb.svg) && exp.recipes.filter(r => r.swaps.length).length > 40);
  ok('export buy links for every ingredient', exp.recipes.every(r => r.ingredients.every(i => i.buy.length === 5)));
  ok('api index for pantry/planner', JSON.parse(fs.readFileSync(path.join(DIR, 'api', 'recipes.json'), 'utf8')).recipes.length === N);
  ok('.nojekyll present', fs.existsSync(path.join(DIR, '.nojekyll')));
  const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.webmanifest'), 'utf8'));
  ok('manifest start/scope relative to base, folder shortcuts', man.start_url === './' && man.scope === './' && man.id === PREFIX + '/' && man.shortcuts.map(s => s.url).join() === 'inventory/,scan/,planner/,list/');
  let noPhp = true;
  for (const d of ['', 'saved', 'pantry', 'planner', 'list', 'offline', 'recipe/butter-chicken', 'cook/butter-chicken']) {
    const html = fs.readFileSync(path.join(DIR, d, 'index.html'), 'utf8');
    if (/(href|src|action|data-api|data-list-url)="[^"]*\.php/.test(html)) { noPhp = false; console.error('  .php link in ' + d); }
  }
  ok('no links to .php files', noPhp);
  const r404 = await fetch(BASE + '/no-such-page/');
  ok('unknown path -> 404.html', r404.status === 404 && (await r404.text()).includes('Page not found'));
  const redir = await fetch(BASE + '/recipe/butter-chicken', { redirect: 'manual' });
  ok('folder without slash redirects', redir.status === 301);

  const p = await open(BASE);

  // ---- same search/filter results as the PHP rules: a running PHP site (PHP_BASE=…) or, by default, tests/find.php over tools/recipes.json
  {
    const queries = ['q=paneer', 'q=chettinad', 'q=dal', 'q=coconut', 'q=%E0%A4%AA%E0%A4%A8%E0%A5%80%E0%A4%B0', 'region=South', 'region=North-East&tag=vegan',
      'diet=veg&category=sweet', 'time=30', 'spice=0', 'tag=jain', 'tag=navratri', 'cuisine=Bengali', 'q=rice&region=East', 'category=breakfast&spice=1', 'q=zzzznotadish',
      'q=butter+paneer', 'q=biriyani', 'q=alu', 'q=gobi', 'q=jain', 'q=dahi', 'q=paneer+butter',
      'q=high+protein+dal', 'q=quick+breakfast', 'q=lady+finger', 'q=nachni', 'q=south+indian+dosa', 'q=no+onion+garlic', 'q=chiken', 'q=ghiya'];
    const ordered = ['q=paneer', 'q=dal', 'q=butter+paneer', 'q=biriyani', 'q=chiken', 'q=coconut', 'q=high+protein+dal', 'q=nachni'];
    let sameOrder = 0;
    let expected = null;
    if (!process.env.PHP_BASE) expected = JSON.parse(require('child_process').execFileSync('php', [path.join(__dirname, 'find.php'), ...queries]).toString());
    let same = 0;
    for (const q of queries) {
      let want;
      if (expected) want = expected[q].map(String).sort().join();
      else {
        const html = await (await fetch(process.env.PHP_BASE + '/index.php?' + q)).text();
        want = (html.match(/class="rcard" data-recipe-id="(\d+)"/g) || []).map(m => m.replace(/\D/g, '')).sort().join();
      }
      await p.go('/?' + q);
      const got = await p.eval('[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden).map(c => c.getAttribute("data-recipe-id")).sort().join()');
      const wantN = want ? want.split(',').length : 0;
      const gotN = await p.eval('document.querySelector("[data-grid]").hidden ? 0 : ' + visibleCards + '.length');
      if (want === (gotN ? got : '') && wantN === gotN) same++; else console.error('  parity ' + q + ': php ' + wantN + ' static ' + gotN);
      if (expected && ordered.includes(q)) {
        const dom = await p.eval(visibleCards + '.map(c => c.getAttribute("data-recipe-id")).join()');
        if (dom === expected[q].map(String).join()) sameOrder++; else console.error('  order ' + q + ': php ' + expected[q].slice(0, 5) + ' static ' + dom.split(',').slice(0, 5));
      }
    }
    if (expected) ok('static ranking order matches the PHP order (' + ordered.length + ' queries)', sameOrder === ordered.length, sameOrder);
    ok('static search/filters match the PHP rules (' + queries.length + ' queries)', same === queries.length, same);
  }
  const offline = { from: 0, to: 0 };

  // ---- catalogue
  await p.go('/');
  await p.eval('localStorage.clear()');
  await p.go('/');
  ok('catalogue ships its first cards; the rest load from data/cards.html', await p.eval('document.querySelectorAll("[data-grid] .rcard").length') === Math.min(N, 24)
    && await p.eval('/\\/rasoi-\\/data\\/cards\\.html\\?v=/.test(document.querySelector("template[data-more-cards]").getAttribute("data-src"))')
    && (fs.readFileSync(path.join(DIR, 'data', 'cards.html'), 'utf8').match(/class="rcard"/g) || []).length === N - Math.min(N, 24));
  ok('count says N recipes before "Show all"', await p.eval(countText) === N + ' recipes', await p.eval(countText));
  await p.eval('document.querySelector("[data-more]").click()');
  await p.eval('window.Rasoi.cardsReady');
  ok('"Show all" renders every card', await p.eval('document.querySelectorAll("[data-grid] .rcard").length') === N && await p.eval('!document.querySelector("[data-more]") && !document.querySelector("template[data-more-cards]")'));
  ok('all visible', await p.eval(visibleCards + '.length') === N);
  ok('count says N recipes', await p.eval(countText) === N + ' recipes', await p.eval(countText));
  ok('no horizontal scroll on catalogue (390px)', await p.eval(noScroll), await p.eval('document.documentElement.scrollWidth'));
  ok('assets load under /rasoi-/', await p.eval('getComputedStyle(document.body).fontFamily.includes("Hind") && [...document.styleSheets].some(s => (s.href || "").includes("/rasoi-/assets/css/app.css"))'));
  ok('footer: static edition note', await p.eval('document.querySelector(".static-note").innerText.includes("Static edition; full version with reviews & admin runs on PHP hosting")'));
  ok('no admin link', await p.eval('!document.querySelector("a[href*=admin]")'));
  // search
  await p.eval('document.querySelector("#f-q").value = "paneer"; document.querySelector("form.finder").requestSubmit()');
  await sleep(150); await p.eval('window.Rasoi && window.Rasoi.cardsReady');
  const nPaneer = await p.eval(visibleCards + '.length');
  ok('search "paneer" filters cards', nPaneer >= 2 && nPaneer < N, nPaneer);
  ok('search updates the URL', await p.eval('location.search') === '?q=paneer');
  ok('search count text', await p.eval(countText) === nPaneer + ' recipes match');
  ok('paneer dishes among results', await p.eval(visibleCards + '.filter(c => /Paneer/.test(c.querySelector(".rcard-title").textContent)).length') >= 2);
  await p.go('/?q=chettinad');
  const nChet = await p.eval(visibleCards + '.length');
  ok('?q=chettinad -> Chettinad dishes match', nChet >= 1 && nChet < 10 && await p.eval(countText) === plural(nChet) && await p.eval(visibleCards + '.some(c => /Chettinad/.test(c.textContent))'), await p.eval(countText));
  await p.go('/?q=%E0%A4%A2%E0%A5%8B%E0%A4%95%E0%A4%B2%E0%A4%BE');  // ढोकला
  ok('Hindi search finds Dhokla', await p.eval(visibleCards + '.map(c => c.querySelector(".rcard-title").textContent).join()').then(t => /Dhokla/.test(t)));
  await p.go('/?q=zzzznotadish');
  ok('no match -> empty state', await p.eval('!document.querySelector("[data-static-empty]").hidden && document.querySelector("[data-grid]").hidden'));
  await p.go('/?region=South&category=breakfast');
  // v3.8: cards show photo, name, time and the veg dot only, so the course is read from the catalogue data by card id
  const catOf = '((c) => { const d = JSON.parse(document.getElementById("catalogue-data").textContent).recipes.find(r => String(r.id) === c.getAttribute("data-recipe-id")); return d && d.category; })';
  ok('region + course filter', await p.eval(visibleCards + '.some(c => /Masala Dosa/.test(c.textContent)) && ' + visibleCards + '.every(c => ' + catOf + '(c) === "breakfast")'));
  ok('sheet radios follow the URL', await p.eval('document.querySelector("form.finder").elements.region.value === "South" && document.querySelector("form.finder").elements.category.value === "breakfast"'));
  ok('Filters badge counts 2', await p.eval('document.querySelector("[data-filters-count]").textContent === "2" && !document.querySelector("[data-filters-count]").hidden'));
  ok('active filters: one removable chip each + Clear all', await p.eval('[...document.querySelectorAll(".active-row .achip")].map(a => a.dataset.k).join() === "region,category" && !document.querySelector("[data-static-clear]").hidden'));
  await p.eval('document.querySelector(".active-row .achip[data-k=region]").click()'); await sleep(150);
  ok('removing a chip drops that filter only', await p.eval('location.search') === '?category=breakfast' && await p.eval('document.querySelector("form.finder").elements.region.value') === '');
  await p.go('/?diet=veg');
  ok('veg filter hides Butter Chicken', await p.eval('!' + visibleCards + '.some(c => /Butter Chicken/.test(c.textContent))'));
  // ---- compact finder: quick chips, the filter sheet
  await p.go('/');
  // v3.8: one row, four chips + "More filters" showing (every option stays in the markup and in the Filters sheet)
  ok('one row of quick chips, no wrap', await p.eval('(() => { const n = document.querySelector(".quick-chips"); const shown = [...n.children].filter(a => a.getClientRects().length); const ys = new Set(shown.map(a => Math.round(a.getBoundingClientRect().top))); return ys.size === 1 && n.children.length >= 8 && shown.length === 5; })()'));
  ok('finder is compact on a phone (search + three ways in + chips < 260 px tall)', await p.eval('document.querySelector("form.finder").getBoundingClientRect().height') < 260, await p.eval('document.querySelector("form.finder").getBoundingClientRect().height'));
  ok('touch targets ≥ 44 px (search, Filters, chips)', await p.eval('[document.querySelector("#f-q"), document.querySelector("[data-filters-open]"), ...[...document.querySelectorAll(".quick-chips .qchip")].filter(e => e.getClientRects().length)].every(e => e.getBoundingClientRect().height >= 44)'));
  await p.eval('[...document.querySelectorAll(".quick-chips .qchip")].find(a => a.dataset.k === "goal" && a.dataset.v === "high-protein").click()'); await sleep(150);
  const nGym = ALL.length ? await p.eval(visibleCards + '.length') : 0;
  ok('quick chip "High protein" filters and is marked', /goal=high-protein/.test(await p.eval('location.search')) && nGym > 5 && nGym < N && await p.eval('document.querySelector(".qchip[data-v=high-protein]").getAttribute("aria-current") === "true"'), nGym);
  await p.eval('document.querySelector(".qchip[data-v=high-protein]").click()'); await sleep(150);
  ok('tapping it again turns it off', await p.eval('location.search') === '' && await p.eval(countText) === N + ' recipes');
  await p.eval('document.querySelector("[data-filters-open]").click()'); await sleep(100);
  ok('Filters opens a modal sheet', await p.eval('document.querySelector("#filters-sheet").open && document.querySelector("#filters-sheet").matches(":modal") && document.querySelector("[data-filters-open]").getAttribute("aria-expanded") === "true"'));
  ok('focus moves into the sheet', await p.eval('document.querySelector("#filters-sheet").contains(document.activeElement)'));
  ok('sheet is a bottom sheet on a phone, inside the screen', await p.eval('(() => { const r = document.querySelector("#filters-sheet").getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && r.top > 40 && r.width === innerWidth; })()'));
  await p.eval('(() => { const r = document.querySelector("#filters-sheet input[name=region][value=North-East]"); r.click(); })()'); await sleep(150);
  ok('choosing an option applies at once (count + Show N)', await p.eval(countText) === plural(NE) && await p.eval('document.querySelector("[data-filters-show] [data-l=en]").textContent') === 'Show ' + NE + ' recipes', await p.eval('document.querySelector("[data-filters-show]").textContent'));
  await p.eval('(() => { const f = document.querySelector("[data-cuisine-find]"); f.value = "ben"; f.dispatchEvent(new Event("input", { bubbles: true })); })()');
  ok('cuisine finder narrows the 50+ cuisines', await p.eval('[...document.querySelectorAll(".cuisine-list .ochip[data-name]")].filter(l => !l.hidden).map(l => l.textContent.trim()).join()') === 'Bengali');
  ok('no horizontal scroll with the sheet open', await p.eval(noScroll));
  await p.eval('document.querySelector("[data-filters-clear]").click()'); await sleep(150);
  ok('Clear all in the sheet resets every group', await p.eval('location.search') === '' && await p.eval(countText) === N + ' recipes' && await p.eval('[..."region diet category time spice goal tag cuisine".split(" ")].every(k => document.querySelector("form.finder").elements[k].value === "")'));
  await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(150);
  ok('Esc closes the sheet and focus returns to Filters', await p.eval('!document.querySelector("#filters-sheet").open && document.activeElement === document.querySelector("[data-filters-open]")'));
  await p.eval('document.querySelector("[data-filters-open]").click()'); await sleep(100);
  await p.eval('document.querySelector("#filters-sheet input[name=time][value=\'30\']").click()'); await sleep(150);
  await p.eval('document.querySelector("[data-filters-show]").click()'); await sleep(150);
  ok('"Show N recipes" closes the sheet with the filter on', await p.eval('!document.querySelector("#filters-sheet").open') && await p.eval('location.search') === '?time=30' && await p.eval('document.querySelector("[data-filters-count]").textContent') === '1');
  // ---- search as you type, across cards that were not in the first HTML
  await p.go('/');
  ok('home starts with only the first cards', await p.eval('document.querySelectorAll("[data-grid] .rcard").length') === Math.min(N, 24));
  const typeQ = async v => { await p.eval('(() => { const i = document.querySelector("#f-q"); i.focus(); i.value = ' + JSON.stringify(v) + '; i.dispatchEvent(new Event("input", { bubbles: true })); })()'); await sleep(450); await p.eval('window.Rasoi.cardsReady'); await sleep(50); };
  await typeQ('soya');
  const soya = await p.eval(visibleCards + '.map(c => c.querySelector(".rcard-title").textContent)');
  ok('typing searches every recipe (cards hydrated) and ranks titles first', soya.length >= 2 && /^Soya Chunk/.test(soya[0]) && /^Soya Chunk/.test(soya[1]), soya);
  ok('live count while typing', await p.eval(countText) === plural(soya.length) && await p.eval('location.search') === '?q=soya');
  ok('matched words highlighted in titles', await p.eval('document.querySelector("[data-grid] .rcard:not([hidden]) .rcard-title mark") && document.querySelector("[data-grid] .rcard:not([hidden]) .rcard-title mark").textContent') === 'Soya');
  ok('autocomplete: combobox with up to 6 options', await p.eval('document.querySelector("#f-q").getAttribute("role") === "combobox" && document.querySelector("#f-q").getAttribute("aria-expanded") === "true" && document.querySelectorAll("#f-q-list [role=option]").length') >= 1);
  await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
  ok('arrow keys move the active option', await p.eval('document.querySelector("#f-q").getAttribute("aria-activedescendant") === "f-q-opt-0" && document.querySelector("#f-q-opt-0").getAttribute("aria-selected") === "true"'));
  await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(50);
  ok('Esc closes the suggestions', await p.eval('document.querySelector("#f-q-list").hidden && document.querySelector("#f-q").getAttribute("aria-expanded") === "false"'));
  await typeQ('high protein dal');
  ok('typed filter words become a chip while the words stay in the box', /goal=high-protein/.test(await p.eval('location.search')) && await p.eval('document.querySelector(".active-row .achip[data-k=goal]") !== null && document.querySelector("#f-q").value === "high protein dal"'));
  await p.eval('document.querySelector("form.finder").requestSubmit()'); await sleep(150);
  ok('Enter moves them out of the box', await p.eval('document.querySelector("#f-q").value') === 'dal' && await p.eval('location.search') === '?q=dal&goal=high-protein', await p.eval('location.search'));
  await p.eval('document.querySelector(".active-row .achip[data-k=goal]").click()'); await sleep(150);
  ok('removing the chip keeps the words', await p.eval('location.search') === '?q=dal');
  await typeQ('panner tikka');
  ok('typo still finds Paneer Tikka first', /^Paneer Tikka/.test(await p.eval(visibleCards + '[0].querySelector(".rcard-title").textContent')));
  await p.go('/?q=chikn+tikka');
  ok('nothing found -> "Did you mean"', await p.eval('!document.querySelector("[data-dym]").hidden && document.querySelector("[data-dym-link]").textContent') === 'chicken tikka', await p.eval('document.querySelector("[data-dym-link]").textContent'));
  await p.eval('document.querySelector("[data-dym-link]").click()'); await sleep(200);
  ok('"Did you mean" runs the suggestion', await p.eval('location.search') === '?q=chicken+tikka' && await p.eval(visibleCards + '.length') >= 1);
  await p.go('/?q=quick+breakfast');
  ok('a shared ?q= with filter words opens as filters', await p.eval('location.search') === '?category=breakfast&time=30' && await p.eval('document.querySelector("#f-q").value') === '' && await p.eval('document.querySelectorAll(".active-row .achip").length') === 2, await p.eval('location.search'));
  await p.go('/');
  await p.eval('document.querySelector(".qchip[data-k=tag][data-v=vegan]").click()');
  await sleep(150); await p.eval('window.Rasoi && window.Rasoi.cardsReady');
  ok('diet chip: vegan', /tag=vegan/.test(await p.eval('location.search')));
  await p.eval('document.querySelector(".qchip[data-k=diet][data-v=veg]").click()'); await sleep(150);
  ok('quick chips combine', /tag=vegan/.test(await p.eval('location.search')) && /diet=veg/.test(await p.eval('location.search')));
  const nVv = await p.eval(visibleCards + '.length');
  await p.eval('history.back()'); await sleep(300);
  ok('back button restores previous filter', await p.eval('location.search') === '?tag=vegan' && await p.eval(visibleCards + '.length') >= nVv);
  await p.go('/?tag=jain');
  ok('Jain chip count = ' + JAIN, await p.eval(countText) === plural(JAIN), await p.eval(countText));
  // favourites
  await p.go('/');
  const favId = await p.eval('document.querySelector("[data-grid] [data-save]").getAttribute("data-save")');
  await p.click('[data-save="' + favId + '"]');
  ok('favourite stored', await p.eval('localStorage.getItem("rasoi.saved.v1")') === '[' + favId + ']');
  await p.go('/saved/');
  ok('saved page shows only favourites', await p.eval(visibleCards + '.length') === 1);
  ok('no horizontal scroll on saved (390px)', await p.eval(noScroll));
  await p.click('[data-save="' + favId + '"]');
  await sleep(100);
  ok('saved empty state', await p.eval('!document.querySelector("[data-saved-empty]").hidden && document.querySelector("[data-static-empty]").hidden'));

  // ---- recipe page
  await p.go('/recipe/pav-bhaji/');
  ok('recipe page renders', await p.eval('document.querySelector("h1").innerText.trim()') === 'Pav Bhaji');
  ok('no horizontal scroll on recipe (390px)', await p.eval(noScroll), await p.eval('document.documentElement.scrollWidth'));
  const ld = await p.eval('JSON.parse(document.querySelector(\'script[type="application/ld+json"]\').textContent)');
  ok('JSON-LD Recipe with absolute Pages URL', ld['@type'] === 'Recipe' && ld.url === 'https://aicodedecode.github.io/rasoi-/recipe/pav-bhaji/' && ld.recipeIngredient.length > 5 && /kcal/.test(ld.nutrition.calories) && !ld.aggregateRating);
  ok('OpenGraph + canonical', await p.eval('document.querySelector(\'meta[property="og:url"]\').content === "https://aicodedecode.github.io/rasoi-/recipe/pav-bhaji/" && document.querySelector(\'meta[property="og:image"]\').content.startsWith("https://aicodedecode.github.io/rasoi-/assets/photos/pav-bhaji-og.jpg?v=") && document.querySelector("link[rel=canonical]").href.endsWith("/rasoi-/recipe/pav-bhaji/")'));
  ok('Hindi name, nutrition, swaps, similar', await p.eval('document.querySelector(".title-alt").innerText.includes("पाव भाजी") && /Approximate/.test(document.querySelector("[data-nutrition]").textContent) && document.querySelectorAll(".similar .rcard").length === 4 && document.querySelector(".similar .rcard-title").textContent.length > 3 && !!document.querySelector(".similar .rcard-time .diet")'));
  ok('dish photo (SVG plate is the fallback)', await p.eval('!!document.querySelector(".recipe-art img.dish-photo") && !!document.querySelector(".recipe-art .photo-credit")'));
  ok('reviews section hidden, no review form', await p.eval('document.querySelector("#reviews").hidden && !document.querySelector("[data-review-form]")'));
  const firstQty = () => p.eval('document.querySelector("[data-qty-for]").innerText.trim()');   // v3.6: both languages in the span, CSS shows one
  ok('base qty 3', (await firstQty()) === '3', await firstQty());
  for (let i = 0; i < 4; i++) await p.click('[data-scale="1"]');
  ok('scaler: 8 servings', await p.eval('document.querySelector("[data-servings-num]").textContent') === '8');
  ok('scaler: qty doubled', (await firstQty()) === '6', await firstQty());
  const cookHref = await p.eval('document.querySelector("[data-cook-link]").getAttribute("href")');
  ok('cook link under base with servings', /^\/rasoi-\/cook\/pav-bhaji\/\?servings=8$/.test(cookHref), cookHref);
  await p.eval('document.querySelector("details.buy").open = true');
  ok('buy links: 5 stores, new tab', await p.eval('document.querySelector("details.buy[open] .menu-stores").children.length === 5 && [...document.querySelectorAll(".store")].every(a => a.target === "_blank" && a.rel.includes("noopener"))'));
  ok('category link goes to filtered catalogue', await p.eval('[...document.querySelectorAll(".recipe-tags a")].some(a => a.getAttribute("href") === "/rasoi-/?category=street")'));
  await p.eval('localStorage.removeItem("rasoi.list.v1")');
  await p.click('[data-add-all]');
  ok('add all to list', await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length') === 14);
  ok('nav count', await p.eval('document.querySelector("[data-list-count]").textContent') === '14');
  // plan from the recipe page
  await p.click('[data-plan-open]');
  await p.eval('document.querySelector("#plan-day").value = "2"; document.querySelector("#plan-meal").value = "dinner"; document.querySelector("[data-plan-form] button[type=submit]").click()');
  ok('recipe -> planner', /"2:dinner":\[\{"id":\d+,"servings":8\}\]/.test(await p.eval('localStorage.getItem("rasoi.plan.v1")')));

  // ---- cook mode
  await p.go(cookHref.slice(PREFIX.length));
  ok('cook mode: checklist for 8', await p.eval('document.querySelector(".cook-sub").innerText.startsWith("For 8 servings")'));
  ok('cook mode: quantities scaled', await p.eval('[...document.querySelectorAll(".mise li")].some(li => /^\\s*6\\s+Potatoes/.test(li.innerText))'), await p.eval('document.querySelector(".mise li").innerText'));
  ok('no horizontal scroll in cook mode (390px)', await p.eval(noScroll));
  const nSteps = await p.eval('document.querySelectorAll("[data-screen]").length - 2');
  ok('cook mode: Get ready', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Get ready');
  await p.click('[data-cook-next]');
  ok('cook mode: Step 1', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Step 1 of ' + nSteps);
  for (let i = 1; i <= nSteps; i++) await p.click('[data-cook-next]');
  ok('cook mode: Finished', await p.eval('!document.querySelector(".cook-finish").hidden && document.querySelector("[data-cook-pos]").textContent === "Finished"'));
  ok('finish screen links back under base', await p.eval('[...document.querySelectorAll(".finish-actions a")].every(a => a.getAttribute("href").startsWith("/rasoi-/"))'));
  await p.go('/cook/masala-chai/?servings=2');
  await p.click('[data-cook-next]');
  await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-toggle]\').click()');
  await sleep(1300);
  const read = await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-read]\').textContent');
  ok('cook timer counts down', read === '1:59' || read === '1:58', read);

  // ---- shopping list: add + merge
  await p.go('/recipe/chole/');
  await p.click('[data-add-all]');
  await p.go('/list/');
  ok('no horizontal scroll on list (390px)', await p.eval(noScroll));
  const onion = await p.eval('[...document.querySelectorAll(".shop-item")].map(li => li.textContent).find(t => /Onions/.test(t)) || ""');
  ok('list merges onions: Pav Bhaji (4 for 8) + Chole (2) = 6', /^\s*6(?!\d)/.test(onion) && /Pav Bhaji/.test(onion) && /Chole/.test(onion), onion.slice(0, 60));
  ok('WhatsApp share link', (await p.eval('document.querySelector("[data-share]").href')).startsWith('https://wa.me/?text='));
  ok('list links back to /rasoi-/recipe/…/', await p.eval('[...document.querySelectorAll(".list-recipes a")].length > 0 && [...document.querySelectorAll(".list-recipes a")].every(a => a.getAttribute("href").startsWith("/rasoi-/recipe/"))'));

  // ---- pantry matcher
  await p.go('/pantry/');
  await sleep(500);
  ok('pantry loads /rasoi-/api/recipes.json', /recipes ready to match/.test(await p.eval('document.querySelector("[data-pantry-count]").textContent')), await p.eval('document.querySelector("[data-pantry-count]").textContent'));
  await p.click('[data-pick="paneer"]'); await p.click('[data-pick="tomato"]');
  ok('pantry ranks matches', await p.eval('document.querySelectorAll(".match").length') > 0 && await p.eval('[...document.querySelectorAll(".match-title")].slice(0, 5).some(a => /Paneer/.test(a.textContent))'));
  ok('pantry result links under base', await p.eval('document.querySelector(".match-title").getAttribute("href").startsWith("/rasoi-/recipe/")'));
  await p.eval('document.querySelector("#pantry-input").value = "दही"; document.querySelector("[data-pantry-add] button").click()');
  ok('pantry: Hindi दही -> curd', await p.eval('JSON.parse(localStorage.getItem("rasoi.pantry.v1")).have.includes("curd")'));
  ok('no horizontal scroll on pantry (390px)', await p.eval(noScroll));

  // ---- planner -> list
  await p.eval('localStorage.removeItem("rasoi.list.v1"); localStorage.removeItem("rasoi.plan.v1")');
  await p.go('/planner/');
  await sleep(500);
  ok('planner: 7 days x 3 meals', await p.eval('document.querySelectorAll(".day").length === 7 && document.querySelectorAll(".meal").length === 21'));
  // v3.7: each meal opens the dish picker; typing + Enter (submit) takes the best match
  const planIdli = i => p.eval(`(() => { document.querySelectorAll(".meal-pick")[${i}].click(); const q = document.querySelector("[data-pick-q]"); q.value = "Idli"; q.dispatchEvent(new Event("input")); document.querySelector("[data-pick-form]").requestSubmit(); })()`);
  await planIdli(0); await planIdli(8);
  ok('planner: 2 dishes', await p.eval('document.querySelectorAll(".meal-item").length') === 2);
  ok('no horizontal scroll on planner (390px)', await p.eval(noScroll));
  await p.click('[data-plan-list]');
  await sleep(1000);
  ok('planner -> list page', await p.eval('location.pathname') === PREFIX + '/list/', await p.eval('location.pathname'));
  const idliRice = await p.eval('[...document.querySelectorAll(".shop-item")].map(li => li.textContent).find(t => /Idli rice/.test(t)) || ""');
  ok('planner list merges idli rice (2 + 2 cups)', /^\s*4 cups/.test(idliRice), idliRice.slice(0, 40));

  // ---- Hindi toggle
  await p.go('/');
  await p.click('[data-lang-toggle]');
  ok('Hindi toggle', await p.eval('document.documentElement.dataset.lang === "hi" && document.querySelector("#page-title").innerText.trim() === "आज क्या पक रहा है?"'));
  ok('Hindi count + placeholder', await p.eval('document.querySelector("[data-results-count]").innerText.trim() === "' + N + ' व्यंजन" && document.querySelector("#f-q").placeholder.startsWith("पनीर")'));
  await p.go('/recipe/masala-dosa/');
  ok('Hindi persists to recipe page', await p.eval('document.querySelector("h1").innerText.trim()') === 'मसाला डोसा');
  ok('Hindi footer note', await p.eval('document.querySelector(".static-note").innerText.includes("स्टैटिक संस्करण")'));
  ok('no horizontal scroll in Hindi (390px)', await p.eval(noScroll));
  await p.click('[data-lang-toggle]');
  ok('back to English', await p.eval('document.querySelector("h1").innerText.trim()') === 'Masala Dosa');

  // ---- 404 page in the browser
  await p.go('/does/not/exist');
  ok('404 page styled under base', await p.eval('document.querySelector("h1").innerText.includes("Page not found") && getComputedStyle(document.body).fontFamily.includes("Hind")'));
  ok('no horizontal scroll on 404 (390px)', await p.eval(noScroll));

  // ---- PWA + offline (the server really goes away)
  await p.go('/recipe/kerala-fish-curry/');
  ok('service worker active, scope = /rasoi-/', await p.eval('Promise.race([navigator.serviceWorker.ready.then(r => !!r.active && new URL(r.scope).pathname === "/rasoi-/"), new Promise(r => setTimeout(() => r(false), 6000))])'));
  ok('app shell precached', await p.eval('caches.match("/rasoi-/offline/").then(r => !!r)') && await p.eval('caches.match("/rasoi-/api/recipes.json").then(r => !!r)'));
  await p.go('/recipe/kerala-fish-curry/');   // controlled now: the page goes into the cache
  await p.go('/');
  await sleep(800);
  offline.from = p.events.length;
  await new Promise(r => { server.close(r); server.closeAllConnections && server.closeAllConnections(); });
  ok('server is down', await fetch(BASE + '/').then(() => false, () => true));
  await p.go('/recipe/kerala-fish-curry/');
  ok('offline: visited recipe opens', await p.eval('!!document.querySelector("h1") && document.querySelector("h1").innerText.includes("Kerala Fish Curry")'), await p.eval('document.title'));
  ok('offline: styles + fonts', await p.eval('getComputedStyle(document.body).fontFamily.includes("Hind")'));
  await p.go('/');
  ok('offline: catalogue opens with its first cards', await p.eval('document.querySelectorAll("[data-grid] .rcard").length') === Math.min(N, 24));
  await p.eval('window.Rasoi.showAllCards()');
  ok('offline: "Show all" works from the cache', await p.eval('document.querySelectorAll("[data-grid] .rcard").length') === N);
  await p.go('/recipe/laal-maas/');
  ok('offline: unvisited page -> offline screen', await p.eval('document.body.innerText.includes("You are offline")'), await p.eval('document.title'));
  await p.go('/list/');
  ok('offline: list works', await p.eval('document.querySelectorAll(".shop-item").length') > 0);
  await p.go('/pantry/');
  await sleep(400);
  ok('offline: pantry has its data', await p.eval('document.querySelectorAll(".match").length') > 0, await p.eval('document.querySelector("[data-pantry-count]").textContent'));
  offline.to = p.events.length;
  // back online for desktop checks
  const server2 = http.createServer(serve);
  await new Promise(r => server2.listen(Number(ORIGIN.split(':')[2]), '127.0.0.1', r));
  for (const pth of ['/', '/recipe/hyderabadi-chicken-dum-biryani/', '/cook/pav-bhaji/', '/pantry/', '/planner/', '/list/']) {
    await p.go(pth, 1280, 900);
    ok('no horizontal scroll at 1280: ' + pth, await p.eval(noScroll));
  }

  // ---- console errors / CSP violations (outside the offline window). In a sandbox without internet the
  // Bootstrap CDN stylesheet may fail to load; that is reported separately, not as an app error.
  const isCdn = e => e.method === 'Log.entryAdded' && /cdn\.jsdelivr\.net/.test(e.params.entry.url || '');
  const errs = p.events.filter((e, i) => !(i >= offline.from && i < offline.to) && !isCdn(e) && (
    e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !(/\/does\/not\/exist/.test(e.params.entry.url || '')))));
  ok('no console errors or CSP violations', errs.length === 0, errs.slice(0, 3).map(e => e.params.entry ? e.params.entry.text + ' ' + (e.params.entry.url || '') : JSON.stringify(e.params).slice(0, 200)));
  const cdn = p.events.filter(isCdn).length;
  if (cdn) console.log('(note: ' + cdn + ' Bootstrap CDN load failure(s), e.g. no internet in this environment)');

  await p.eval('localStorage.clear()');
  p.close();
  server2.close();
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
