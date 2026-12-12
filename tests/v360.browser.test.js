// v3.6: full Hindi recipe content and the click-to-load recipe video, at 390x844 with touch emulation and real taps.
//   php tools/build_static.php && node tests/v360.browser.test.js [static-dir] [/rasoi-] [group]
// groups: hindi (recipe, switch, scale, cook, list, planner, kitchen, search, offline), video, touch (A16/A17); default all.
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, swOffline, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (process.env.V) console.log('  ' + (cond ? 'ok ' : 'NO ') + name); if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); } };
const until = async (p, expr, ms = 4000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };
const WATCH = `(() => { window.__cw = []; if (!window.CloseWatcher) return; const C = window.CloseWatcher;
  window.CloseWatcher = function (o) { const w = new C(o); window.__cw.push(w); return w; }; window.CloseWatcher.prototype = C.prototype; })();`;
const DEV = /[\u0900-\u097F]/;

async function page(BASE, lang) {
  const p = await openPage(BASE);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }] });
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH + (lang ? `try{if(!sessionStorage.getItem('__l')){localStorage.setItem('rasoi.lang','${lang}');sessionStorage.setItem('__l','1')}}catch(e){}` : '') });
  await p.send('Network.enable');
  p.go2 = u => p.go(u, 390, 844);
  p.tap = async (sel, idx = 0) => {
    const q = `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[${idx}]`;
    // v3.8: a control inside a closed "⋯" menu or collapsible section takes one more real tap, on its summary, first
    const shut = await p.eval(`(() => { const e = ${q}; const d = e && !e.matches('summary') && e.closest('details:not([open])'); if (!d) return false; d.querySelector(':scope > summary').setAttribute('data-test-open', ''); return true; })()`);
    if (shut) { await p.tap('[data-test-open]'); await p.eval('document.querySelector("[data-test-open]").removeAttribute("data-test-open"); 1'); }
    const r = await p.eval(`(() => { const e = ${q}; if (!e) return null; e.scrollIntoView({ block: 'center' }); return 1; })()`);
    if (!r) return false;
    await sleep(350);
    const b = await p.eval(`(() => { const e = ${q}; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b[0], y: b[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    return true;
  };
  p.openFolds = () => p.eval('document.querySelectorAll("details.fold").forEach(d => { d.open = true; }); 1');   // v3.8: read what the collapsible sections hold
  // visible text of the elements matching sel (CSS hides the other language)
  p.vis = sel => p.eval(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length).map(e => e.innerText.trim()).join('\\n')`);
  p.yt = () => p.events.filter(m => m.method === 'Network.requestWillBeSent' && /youtube|ytimg|googlevideo|doubleclick|ggpht/.test(m.params.request.url)).map(m => m.params.request.url);
  return p;
}

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const run = g => !ONLY || ONLY === g;

  if (run('hindi')) {
    // ---------------------------------------------------------------- H1 recipe page fully in Hindi
    const p = await page(BASE, 'hi');
    await p.go2(PREFIX + '/recipe/butter-chicken/'); await p.openFolds();
    ok('H1 page is in Hindi', await p.eval('document.documentElement.getAttribute("data-lang")') === 'hi');
    const lede = await p.vis('.recipe-folds .lede'), ing = await p.vis('.ing-list .ing-label'), stepsT = await p.vis('.steps li p[data-step-text]');
    const serve = await p.vis('.serve p'), subs = await p.vis('.subs li'), ahead = await p.vis('.callout');
    ok('H1 description in Hindi', DEV.test(lede) && !/Delhi's famous/.test(lede), lede.slice(0, 80));
    ok('H1 ingredient names in Hindi (no English names visible)', DEV.test(ing) && !/Boneless chicken|Kasuri methi|Fresh cream/.test(ing), ing.slice(0, 160));
    ok('H1 ingredient amounts use Hindi units', /छोटा चम्मच|बड़े? चम्मच/.test(ing) && /कप/.test(ing) && !/\btsp\b|\btbsp\b/.test(ing), ing.slice(0, 200));
    ok('H1 ingredient notes in Hindi', /मैरिनेड के लिए|भिगोया/.test(ing), ing.slice(0, 200));
    const stepLines = stepsT.split('\n').filter(Boolean);
    ok('H1 every step in Hindi', stepLines.length === 7 && stepLines.every(s => DEV.test(s) && !/\b(the|and|until)\b/.test(s)), stepLines);
    ok('H1 serving tips + substitutions + make-ahead in Hindi', DEV.test(serve) && DEV.test(subs) && DEV.test(ahead) && !/Serve with|No cream/.test(serve + subs), [serve, subs, ahead]);
    ok('H1 cuisine link in Hindi', /पंजाबी/.test(await p.vis('.recipe-tags')));
    ok('H1 timer label in Hindi', /मिनट/.test(await p.vis('.step-timer')));
    // ---------------------------------------------------------------- H2 instant switch, persisted
    const navs = p.events.filter(m => m.method === 'Page.frameNavigated').length;
    await p.tap('[data-lang-toggle]'); await sleep(200);
    const en = await p.vis('.steps li p[data-step-text]');
    ok('H2 switch to English without reload', /Mix curd, ginger-garlic paste/.test(en) && !DEV.test(en) && p.events.filter(m => m.method === 'Page.frameNavigated').length === navs, en.slice(0, 80));
    ok('H2 English ingredient names', /Boneless chicken/.test(await p.vis('.ing-list .ing-label')));
    await p.tap('[data-lang-toggle]'); await sleep(200);
    ok('H2 back to Hindi', DEV.test(await p.vis('.steps li p[data-step-text]')));
    await p.reload(); await p.openFolds();
    ok('H2 Hindi persists after reload', await p.eval('localStorage.getItem("rasoi.lang")') === 'hi' && DEV.test(await p.vis('.recipe-folds .lede')));
    // ---------------------------------------------------------------- H3 servings scaler keeps Hindi
    const before = await p.vis('[data-qty-for="3"]');   // 1 tbsp ginger-garlic paste at 4 servings
    await p.tap('[data-scale="1"]'); await p.tap('[data-scale="1"]'); await p.tap('[data-scale="1"]'); await p.tap('[data-scale="1"]');
    const after = await p.vis('[data-qty-for="3"]'), step1 = (await p.vis('.steps li p[data-step-text]')).split('\n')[1];
    ok('H3 Hindi amount scales (4 → 8 servings)', /1 बड़ा चम्मच/.test(before) && /2 बड़े चम्मच/.test(after), [before, after]);
    ok('H3 amounts inside Hindi steps scale', /2 बड़े चम्मच/.test(step1), step1);
    // ---------------------------------------------------------------- H5 list from the recipe, in Hindi
    await p.tap('[data-list-toggle="1"]'); await sleep(300);
    ok('H5 toast names the ingredient in Hindi', /बोनलेस चिकन/.test(await p.eval('(document.querySelector(".toast-msg") || {}).textContent || ""')), await p.eval('(document.querySelector(".toast-msg") || {}).textContent || ""'));
    await p.go2(PREFIX + '/list/');
    const li = await p.vis('.shop-item');
    ok('H5 list item in Hindi with Hindi amount', /बोनलेस चिकन/.test(li) && /ग्राम/.test(li) && /बटर चिकन/.test(li), li);
    await p.tap('[data-lang-toggle]'); await sleep(250);
    ok('H5 list switches to English instantly', /Boneless chicken/.test(await p.vis('.shop-item')), await p.vis('.shop-item'));
    await p.tap('[data-lang-toggle]'); await sleep(200);
    // ---------------------------------------------------------------- H4 cook mode in Hindi
    await p.go2(PREFIX + '/cook/butter-chicken/');
    const mise = await p.vis('.mise');
    ok('H4 cook mode ingredients in Hindi', DEV.test(mise) && !/Boneless chicken/.test(mise) && /बड़ा चम्मच/.test(mise), mise.slice(0, 120));
    await p.tap('[data-cook-next]'); await sleep(250);
    const ct = await p.vis('[data-screen="1"] .cook-text');
    ok('H4 cook step in Hindi', DEV.test(ct) && !/Mix curd/.test(ct), ct);
    ok('H4 read-aloud text is the Hindi step only', await p.eval('(() => { const t = window.Rasoi.Cook.text(); return /[\\u0900-\\u097F]/.test(t) && !/Mix curd|Step/.test(t); })()'), await p.eval('window.Rasoi.Cook.text()'));
    // ---------------------------------------------------------------- H6 planner → shopping list in Hindi
    await p.go2(PREFIX + '/planner/');
    await until(p, '!!document.querySelector("[data-plan-fill]") && !document.querySelector("[data-plan-fill]").disabled');   // v3.7: the dish picker sheet; typing + Enter in it
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    await p.send('Input.insertText', { text: 'rajma' });
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await sleep(400);
    ok('H6 planned dish shows its Hindi name', /राजमा/.test(await p.eval('(document.querySelector("[data-week] .meal-dish") || {}).textContent || ""')));
    await p.tap('[data-plan-list]'); await sleep(700);
    if (!/\/list\//.test(await p.eval('location.pathname'))) await p.go2(PREFIX + '/list/');
    const pl = await p.vis('.shop-item');
    ok('H6 planner shopping list items in Hindi', /राजमा/.test(pl) && /प्याज़|टमाटर/.test(pl) && !/Onion|Tomato/.test(pl), pl.slice(0, 200));
    p.close();

    // ---------------------------------------------------------------- H7 kitchen status + deduction sheet in Hindi (matched by key)
    const k = await page(BASE, 'hi');
    await k.go2(PREFIX + '/recipe/aloo-gobi/');
    await k.eval(`(() => { const R = window.Rasoi; const s = R.Store; s.set(s.KEYS.kitchen, { v: 1, items: [
      { id: 'k1', key: 'potato', name: 'Potato', qty: 1000, unit: 'g', added: '2026-12-07' },
      { id: 'k2', key: 'cauliflower', name: 'Cauliflower', qty: 1, unit: 'pcs', added: '2026-12-07' } ] }); return 1; })()`);
    await k.reload();
    const ks = await k.vis('[data-kstatus-text]');
    ok('H7 kitchen status lists missing items in Hindi', DEV.test(ks) && !/Turmeric|Cumin/.test(ks), ks.slice(0, 160));
    const missHi = await k.eval(`(() => { const r = JSON.parse(document.getElementById('recipe-data').textContent); return r.ingredients.every(i => i.key && (i.hi || '').length > 0); })()`);
    ok('H7 every ingredient carries its canonical key and a Hindi name', missHi);
    k.close();

    // ---------------------------------------------------------------- H8 Hindi search
    const s = await page(BASE, 'hi');
    for (const [q, want] of [['राजमा', 'rajma-masala'], ['पनीर', 'paneer'], ['आलू', 'aloo'], ['छोले', 'chole']]) {
      await s.go2(PREFIX + '/?q=' + encodeURIComponent(q));
      await until(s, 'document.querySelectorAll(".rcard:not([hidden])").length > 0', 3000);
      const slugs = await s.eval(`[...document.querySelectorAll('.rcard')].filter(c => c.getClientRects().length).slice(0, 8).map(c => (c.querySelector('a').getAttribute('href') || '').split('/recipe/')[1] || '')`);
      ok('H8 Hindi search "' + q + '" finds ' + want, slugs.some(x => x.indexOf(want) === 0), slugs);
    }
    s.close();

    // ---------------------------------------------------------------- H9 offline: a visited recipe still opens in Hindi
    const o = await page(BASE, 'hi');
    await o.go2(PREFIX + '/recipe/chole/');
    await until(o, 'navigator.serviceWorker && navigator.serviceWorker.controller !== null', 4000) || await o.reload();
    await o.go2(PREFIX + '/recipe/chole/'); await sleep(500);
    const st = {};
    await o.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await swOffline(true, st);
    await o.reload();
    const off = await o.vis('.steps li p[data-step-text]');
    ok('H9 offline recipe page opens in Hindi', DEV.test(off) && /कुकर/.test(off), off.slice(0, 80));
    await o.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await swOffline(false, st);
    o.close();
  }

  if (run('video')) {
    // ---------------------------------------------------------------- V1 nothing from YouTube before the tap
    const p = await page(BASE, 'hi');
    await p.go2(PREFIX + '/recipe/butter-chicken/');
    await p.eval('window.scrollTo(0, document.body.scrollHeight); 1'); await sleep(500); await p.eval('window.scrollTo(0, 0); 1');
    ok('V1 no YouTube request before the tap', p.yt().length === 0, p.yt());
    ok('V1 no iframe in the page before the tap', await p.eval('document.querySelectorAll("iframe").length') === 0);
    await p.tap('.recipe-more > summary'); await sleep(200);   // v3.8: the video sits in the recipe's ⋯ menu
    ok('V1 "वीडियो देखें" button shown', /वीडियो देखें/.test(await p.vis('[data-video-open]')));
    ok('V1 CSP allows only youtube-nocookie.com frames', await p.eval(`(() => { const c = document.querySelector('meta[http-equiv="Content-Security-Policy"]').content; return /frame-src https:\\/\\/www\\.youtube-nocookie\\.com(;|$)/.test(c) && !/frame-src[^;]*youtube\\.com\\b(?!-)/.test(c.replace('youtube-nocookie.com', '')); })()`));
    ok('V1 recipe page is not cross-origin isolated (the player needs that)', await p.eval('self.crossOriginIsolated === false'));
    await p.eval(`window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); 1`);
    // ---------------------------------------------------------------- V2 tap → sheet with the nocookie iframe, Hindi video first
    await p.tap('[data-video-open]'); await sleep(400);
    ok('V2 sheet opens on tap', await p.eval('document.querySelector("[data-video-sheet]").open'));
    const src = await p.eval('(document.querySelector("[data-video-frame] iframe") || {}).src || ""');
    const first = await p.eval('JSON.parse(document.getElementById("video-data").textContent).find(v => v.lang === "hi").id');
    ok('V2 iframe is youtube-nocookie.com/embed with the Hindi video', src.indexOf('https://www.youtube-nocookie.com/embed/' + first) === 0, src);
    ok('V2 iframe is lazy and titled', await p.eval('(() => { const f = document.querySelector("[data-video-frame] iframe"); return f.getAttribute("loading") === "lazy" && f.title.length > 3; })()'));
    ok('V2 "Open in YouTube" link points at the same video', (await p.eval('document.querySelector("[data-video-yt]").href')) === 'https://www.youtube.com/watch?v=' + first);
    await sleep(1500);
    ok('V2 the CSP did not block the player', (await p.eval('window.__csp')).length === 0, await p.eval('window.__csp'));
    ok('V2 YouTube requests start only now, from the nocookie domain first', p.yt().length > 0 && /youtube-nocookie\.com/.test(p.yt()[0]), p.yt().slice(0, 3));
    // English choice
    const n = await p.eval('document.querySelectorAll("[data-video-pick]").length');
    if (n > 1) {
      await p.click('[data-video-pick="1"]'); await sleep(200);   // a CDP touch next to the playing cross-origin player is never acknowledged
      const s2 = await p.eval('(document.querySelector("[data-video-frame] iframe") || {}).src || ""');
      ok('V2 language chip switches to the English video', s2.indexOf('/embed/' + await p.eval('JSON.parse(document.getElementById("video-data").textContent)[1].id')) > 0, s2);
    }
    // ---------------------------------------------------------------- V3 Android back closes it and stops the video
    const hasCW = await p.eval('!!window.CloseWatcher');
    const href = await p.eval('location.href');
    if (hasCW) await p.eval('(window.__cw[window.__cw.length - 1] || { requestClose() {} }).requestClose(); 1');
    else await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(300);
    ok('V3 Android back closes the video sheet', await p.eval('!document.querySelector("[data-video-sheet]").open'));
    ok('V3 ... removes the player (video stops) and stays on the recipe', await p.eval('document.querySelectorAll("iframe").length') === 0 && await p.eval('location.href') === href);
    // reopen + close button
    await p.tap('[data-video-open]'); await sleep(300);
    await p.click('[data-video-close]'); await sleep(200);
    ok('V3 close button closes it too', await p.eval('!document.querySelector("[data-video-sheet]").open && document.querySelectorAll("iframe").length === 0'));
    p.close();

    // ---------------------------------------------------------------- V4 English page: English video first; no-video dish: search link
    const e = await page(BASE, 'en');
    await e.go2(PREFIX + '/recipe/chole/');
    await e.tap('[data-video-open]'); await sleep(300);
    const enFirst = await e.eval('(JSON.parse(document.getElementById("video-data").textContent).find(v => v.lang === "en") || {}).id');
    ok('V4 English page plays the English video first', (await e.eval('(document.querySelector("[data-video-frame] iframe") || {}).src || ""')).indexOf('/embed/' + enFirst) > 0);
    await e.go2(PREFIX + '/recipe/tamatar-dal-shorba/');
    const sl = await e.eval('(() => { const a = document.querySelector("[data-video-search]"); return a ? a.href : ""; })()');
    ok('V4 a dish with no checked video links to a YouTube search', /^https:\/\/www\.youtube\.com\/results\?search_query=Tamatar/.test(sl) && await e.eval('!document.querySelector("[data-video-sheet]")'), sl);
    ok('V4 the search link opens in a new tab', await e.eval('document.querySelector("[data-video-search]").target === "_blank" && /noopener/.test(document.querySelector("[data-video-search]").rel)'));
    // ---------------------------------------------------------------- V5 profile setting hides the button
    await e.eval(`(() => { const s = window.Rasoi.Store; s.set(s.KEYS.profile, Object.assign(window.Rasoi.Profile.get(), { video: false })); return 1; })()`);
    await e.go2(PREFIX + '/recipe/butter-chicken/');
    ok('V5 "Show video button" off hides it (before first paint)', await e.eval('document.documentElement.getAttribute("data-video") === "off" && !document.querySelector("[data-video-open]").getClientRects().length'));
    await e.go2(PREFIX + '/profile/');
    ok('V5 profile page has the setting, set to Hide', await e.eval('(document.querySelector("input[name=video][value=off]") || {}).checked === true'));
    await e.tap('input[name=video][value=on]'); await sleep(200);
    await e.tap('[data-pr-save]'); await sleep(200);
    await e.go2(PREFIX + '/recipe/butter-chicken/');
    ok('V5 turned back on, the button shows again', await e.eval('document.querySelector("[data-video-open]").getClientRects().length > 0'));
    // ---------------------------------------------------------------- V6 /scan/ is still cross-origin isolated (the sw adds the headers there only)
    await e.go2(PREFIX + '/scan/');
    await until(e, 'navigator.serviceWorker.controller !== null', 5000);
    await e.go2(PREFIX + '/scan/');
    ok('V6 /scan/ is still cross-origin isolated', await e.eval('self.crossOriginIsolated === true'));
    await e.go2(PREFIX + '/recipe/butter-chicken/');
    ok('V6 recipe page under the service worker is not isolated', await e.eval('navigator.serviceWorker.controller !== null && self.crossOriginIsolated === false'));
    ok('V6 the service worker never caches YouTube', await e.eval(`caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.keys())))).then(all => all.flat().every(r => !/youtube|ytimg/.test(r.url)))`));
    e.close();
  }

  if (run('touch')) {
    // ---------------------------------------------------------------- A16 / A17 touch targets
    const p = await page(BASE, 'en');
    await p.go2(PREFIX + '/recipe/butter-chicken/');
    const sz = await p.eval(`(() => { const m = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
      return { list: m('.list-btn'), buy: m('details.buy > summary'), foot: m('.site-footer a'), credit: m('.photo-credit a'), video: m('[data-video-open]') }; })()`);
    const all44 = a => a.length > 0 && a.every(([w, h]) => w >= 44 && h >= 44);
    ok('A16 every ingredient "Add to list" button is ≥ 44×44', all44(sz.list), sz.list.slice(0, 3));
    ok('A16 every Buy button is ≥ 44×44', all44(sz.buy), sz.buy.slice(0, 3));
    ok('A17 footer links are ≥ 44 px tall', sz.foot.length > 0 && sz.foot.every(([, h]) => h >= 44), sz.foot);
    ok('A17 photo credit links are ≥ 44 px tall', sz.credit.length > 0 && sz.credit.every(([, h]) => h >= 44), sz.credit);
    ok('A17 ingredient tick labels are ≥ 44 px tall', await p.eval(`[...document.querySelectorAll('.ing-label')].every(l => l.getBoundingClientRect().height >= 44)`));
    ok('V the Watch video button is ≥ 44 px', all44(sz.video), sz.video);
    const over = await p.eval('document.documentElement.scrollWidth <= window.innerWidth');
    ok('A16 no sideways scroll at 390 px', over);
    p.close();
  }

  server.close();
  console.log(`v360-browser${ONLY ? ' ' + ONLY : ''}: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
