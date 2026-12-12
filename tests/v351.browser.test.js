// v3.5.1 regressions from the full audit (work/AUDIT-v35.md), at 390x844 with touch emulation and real touch taps.
//   php tools/build_static.php && node tests/v351.browser.test.js [static-dir] [/rasoi-]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const until = async (p, expr, ms = 4000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };

// Android's back button / gesture asks the page's close watchers first (Chromium CloseWatcher). Record them so the
// test can press "back" with requestClose(), exactly what the system back does.
const WATCH = `(() => { window.__cw = []; if (!window.CloseWatcher) return; const C = window.CloseWatcher;
  window.CloseWatcher = function (o) { const w = new C(o); window.__cw.push(w); return w; }; window.CloseWatcher.prototype = C.prototype; })();`;

async function page(BASE, lang) {
  const p = await openPage(BASE);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (!process.env.NOMEDIA) await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }] });
  if (!process.env.NOWATCH) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH + (lang ? `try{localStorage.setItem('rasoi.lang','${lang}')}catch(e){}` : '') });
  p.go2 = u => p.go(u, 390, 844);
  p.tap = async (sel, idx = 0) => {
    const r = await p.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[${idx}]; if (!e) return null; e.scrollIntoView({ block: 'center' });
      const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (!r) return false;
    await sleep(350);   // let a smooth scroll settle: a touch sent mid-scroll is never acknowledged over CDP
    const r2 = await p.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[${idx}]; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    r[0] = r2[0]; r[1] = r2[1];
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    return true;
  };
  return p;
}

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;

  // ---------------------------------------------------------------- A2: Android back closes an open Buy menu
  {
    if (process.env.V) console.log('  .. A2');
    const p = await page(BASE);
    await p.go2(PREFIX + '/recipe/aloo-gobi/');
    const hasCW = await p.eval('!!window.CloseWatcher');
    if (!hasCW) console.log('  (this Chromium has no CloseWatcher: A2 checks skipped)');
    else {
      await p.tap('details.buy > summary', 0); await sleep(150);
      ok('A2 Buy menu opens', await p.eval('document.querySelectorAll("details.buy[open]").length') === 1);
      ok('A2 an open Buy menu registers a close watcher (Android back)', await p.eval('window.__cw.length') >= 1, await p.eval('window.__cw.length'));
      const before = await p.eval('location.href');
      await p.eval('(window.__cw[window.__cw.length - 1] || { requestClose() {} }).requestClose(); 1'); await sleep(150);
      ok('A2 Android back closes the Buy menu ...', await p.eval('document.querySelectorAll("details.buy[open]").length') === 0);
      ok('A2 ... and stays on the recipe', await p.eval('location.href') === before);
      // closing it another way (tap elsewhere) releases the watcher, so the next back is a normal back
      await p.tap('details.buy > summary', await p.eval('document.querySelectorAll("details.buy").length - 1')); await sleep(150);   // well below the first menu (the open menu covers the next rows)
      const n = await p.eval('window.__cw.length');
      await p.tap('#method-title'); await sleep(150);
      ok('A2 a tap elsewhere closes it', await p.eval('document.querySelectorAll("details.buy[open]").length') === 0);
      await p.eval('(window.__cw[window.__cw.length - 1] || { requestClose() {} }).requestClose(); 1'); await sleep(100);
      ok('A2 ... and its watcher no longer reopens/closes anything', await p.eval('document.querySelectorAll("details.buy[open]").length') === 0 && n >= 2);
    }
    p.close();
  }

  // ---------------------------------------------------------------- A3: tap targets >= 44 px on a touch phone
  {
    if (process.env.V) console.log('  .. A3');
    const p = await page(BASE);
    const small = [];
    for (const pg of ['/', '/recipe/butter-chicken/', '/cook/butter-chicken/', '/inventory/', '/scan/', '/planner/', '/pantry/', '/profile/', '/ai/', '/list/']) {
      await p.go2(PREFIX + pg); await sleep(300);
      const s = await p.eval(`[...document.querySelectorAll('.btn, .step-btn, .icon-btn, .lang-btn, .brand, [data-week] .meal-pick, .bnav a')].filter(e => e.getClientRects().length && !e.closest('[hidden], dialog:not([open])'))
        .map(e => { const b = e.getBoundingClientRect(); return [(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30), Math.round(b.width), Math.round(b.height)]; }).filter(x => x[2] < 44 || x[1] < 44)`);
      s.forEach(x => small.push(pg + ' ' + x.join(' ')));
    }
    ok('A3 every button, stepper, header control and planner box is at least 44x44 px', small.length === 0, small.slice(0, 12));
    p.close();
  }

  // ---------------------------------------------------------------- A4: Scan -> Add to Kitchen offers the recipes next
  {
    if (process.env.V) console.log('  .. A4');
    const p = await page(BASE);
    await p.go2(PREFIX + '/scan/');
    await p.tap('[data-scan-manual]'); await until(p, '!!document.querySelector("dialog[open] [data-picker-item]")');
    await p.tap('dialog[open] [data-picker-item]', 0); await p.tap('dialog[open] [data-picker-item]', 1);
    await p.tap('dialog[open] [data-picker-done]'); await sleep(400);
    await p.tap('[data-scan-add]'); await sleep(700);
    const link = await p.eval(`(() => { const a = [...document.querySelectorAll('[data-scan-status] a')].find(x => /cook=now/.test(x.href)); return a ? [a.textContent.trim(), a.getClientRects().length > 0] : null; })()`);
    ok('A4 after "Add to Kitchen" a visible "See what I can cook" link goes to recipes you can cook now', link && link[1] && /cook/i.test(link[0]), link);
    p.close();
  }

  // ---------------------------------------------------------------- A5: pantry results are one tap away after a pick
  {
    if (process.env.V) console.log('  .. A5');
    const p = await page(BASE);
    await p.go2(PREFIX + '/pantry/');
    await until(p, '!/Loading|लोड/.test(document.querySelector("[data-pantry-count]").textContent)');
    ok('A5 no jump button before anything is picked', await p.eval('!document.querySelector("[data-pantry-jump]") || !document.querySelector("[data-pantry-jump]").getClientRects().length'));
    await p.tap('[data-pick]', 0); await sleep(400);
    const j = await p.eval(`(() => { const a = document.querySelector('[data-pantry-jump]'); if (!a || !a.getClientRects().length) return null; const b = a.getBoundingClientRect(); return [a.textContent.trim(), Math.round(b.top), Math.round(b.height)]; })()`);
    ok('A5 after a pick a "See N recipes" button shows, on screen, 44 px tall', j && /\d/.test(j[0]) && j[1] > 0 && j[1] < 844 && j[2] >= 44, j);
    await p.tap('[data-pantry-jump]'); await sleep(700);
    const top = await p.eval('Math.round(document.querySelector("[data-pantry-results] li").getBoundingClientRect().top)');
    ok('A5 tapping it brings the first matching recipe on screen', top >= 0 && top < 844, top);
    p.close();
  }

  // ---------------------------------------------------------------- A6: Hindi on /saved/ and the 404 page
  {
    if (process.env.V) console.log('  .. A6');
    const p = await page(BASE, 'hi');
    await p.go2(PREFIX + '/saved/'); await sleep(300);
    const c = await p.eval('document.querySelector("[data-results-count]").innerText.trim()');
    ok('A6 /saved/ count is in Hindi in Hindi mode (catalogue.js no longer overwrites it in English)', /सहेजे/.test(c) && !/saved/.test(c), c);
    await p.go2(PREFIX + '/no-such-page/'); await sleep(300);
    const h1 = await p.eval('document.querySelector("h1").innerText.trim() + " | " + (document.querySelector("main .btn") || {}).innerText');
    ok('A6 the 404 page is in Hindi in Hindi mode', /[\u0900-\u097F]/.test(h1) && !/Page not found|Back to all/.test(h1), h1);
    p.close();
  }

  // ---------------------------------------------------------------- A11: planner takes a partial dish name
  {
    if (process.env.V) console.log('  .. A11');
    const p = await page(BASE);
    await p.go2(PREFIX + '/planner/');
    await until(p, '!!document.querySelector("[data-plan-fill]") && !document.querySelector("[data-plan-fill]").disabled');   // v3.7: the dish picker sheet; typing + Enter in it
    await p.tap('[data-week] .meal-pick', 0);
    await until(p, '!!document.querySelector("dialog[data-pick-sheet][open]")');
    await p.send('Input.insertText', { text: 'rajma' });
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await sleep(400);
    const plan = await p.eval('JSON.parse(localStorage.getItem("rasoi.plan.v1") || "{}")');
    const slot = plan.slots && plan.slots['0:breakfast'];
    ok('A11 typing "rajma" + Enter plans Rajma Masala (not "Pick a dish")', slot && slot.length === 1 && slot[0].id === 5, plan);
    ok('A11 ... and the planned dish shows by name', /Rajma Masala/.test(await p.eval('(document.querySelector("[data-week] .meal-dish") || {}).textContent || ""')));
    p.close();
  }


  // ---------------------------------------------------------------- A3b: recipe tag + breadcrumb links are 44 px on a touch phone
  {
    if (process.env.V) console.log('  .. A3b');
    const p = await page(BASE);
    const small = []; let n = 0;
    for (const pg of ['/recipe/aloo-gobi/', '/recipe/butter-chicken/', '/recipe/besan-ladoo/', '/recipe/masala-dosa/']) {
      await p.go2(PREFIX + pg); await sleep(250);
      const s = await p.eval(`[...document.querySelectorAll('.crumb a, .recipe-tags a, a.tag, a.hbadge')].filter(e => e.getClientRects().length)
        .map(e => { const b = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 24), Math.round(b.width), Math.round(b.height)]; })`);
      n += s.length; s.filter(x => x[1] < 44 || x[2] < 44).forEach(x => small.push(pg + ' ' + x.join(' ')));
    }
    ok('A3b recipe pages have tag/breadcrumb links to measure', n >= 12, n);
    ok('A3b every breadcrumb, region/cuisine/course link, diet/festival tag and health badge is at least 44x44 px', small.length === 0, small.slice(0, 12));
    p.close();
    if (!process.env.NOMEDIA) {   // a mouse keeps the compact pills
      const q = await openPage(BASE); await q.go(PREFIX + '/recipe/aloo-gobi/', 1280, 900);
      const h = await q.eval('Math.round((document.querySelector("a.tag") || document.body).getBoundingClientRect().height)');
      ok('A3b on a fine pointer the tag pills stay compact', h > 0 && h < 40, h);
      q.close();
    }
  }

  // ---------------------------------------------------------------- A14: Hindi skip link + recipe nutrition note
  {
    if (process.env.V) console.log('  .. A14');
    const p = await page(BASE, 'hi');
    await p.go2(PREFIX + '/recipe/butter-chicken/'); await sleep(300);
    const sk = await p.eval('document.querySelector(".skip-link").innerText.trim()');
    ok('A14 the skip link reads in Hindi in Hindi mode', /सामग्री/.test(sk) && !/Skip/.test(sk), sk);
    await p.tap('details[data-fold=nutrition] > summary'); await sleep(200);   // v3.8: nutrition is a collapsible section
    const nh = await p.eval('document.querySelector("[data-nutri-hint]").innerText.trim()');
    ok('A14 the nutrition note is in Hindi in Hindi mode, with the numbers', /अनुमानित/.test(nh) && !/Approximate, per serving/.test(nh) && /\d/.test(nh), nh.slice(0, 80));
    p.close();
    const e = await page(BASE, 'en');
    await e.go2(PREFIX + '/recipe/butter-chicken/'); await sleep(300);
    await e.tap('details[data-fold=nutrition] > summary'); await sleep(200);
    ok('A14 English mode keeps the English skip link and note', await e.eval('/Skip to content/.test(document.querySelector(".skip-link").innerText) && /Approximate, per serving of \\d+\\. Worked out from \\d+ of \\d+/.test(document.querySelector("[data-nutri-hint]").innerText)'));
    e.close();
  }

  // ---------------------------------------------------------------- A15: Android back in cook mode with a timer running asks first
  {
    if (process.env.V) console.log('  .. A15');
    const p = await page(BASE);
    await p.go2(PREFIX + '/recipe/kanda-poha/'); await sleep(200);
    await p.go2(PREFIX + '/cook/kanda-poha/'); await sleep(200);
    if (!await p.eval('!!window.CloseWatcher')) console.log('  (this Chromium has no CloseWatcher: A15 checks skipped)');
    else {
      ok('A15 no back watcher while no timer runs', await p.eval('window.__cw.length') === 0, await p.eval('window.__cw.length'));
      await p.tap('[data-cook-next]'); await sleep(200);
      await p.tap('[data-timer-toggle]', 0); await sleep(400);
      ok('A15 a running timer arms a back watcher', await p.eval('window.__cw.length') >= 1);
      const press = () => p.eval('(window.__cw[window.__cw.length - 1] || { requestClose() {} }).requestClose(); 1');
      await press(); await sleep(300);
      const sh = await p.eval(`(() => { const d = document.querySelector('dialog[data-timer-back]'); return d && d.open ? [d.innerText, location.pathname] : null; })()`);
      ok('A15 back asks "A timer is still running" with Keep running / Stop / Stay, and stays in cook mode', sh && /still running/.test(sh[0]) && /Keep running/.test(sh[0]) && /Stop timer/.test(sh[0]) && /\/cook\//.test(sh[1]), sh);
      ok('A15 ... the timer is still running while it asks', await p.eval('!!document.querySelector("[data-timer].is-running")'));
      await p.tap('dialog[open] [data-tback-stay]'); await sleep(300);
      ok('A15 "Stay" closes the sheet, the timer runs on, and back is watched again', await p.eval('!document.querySelector("dialog[data-timer-back]").open && !!document.querySelector("[data-timer].is-running") && /\\/cook\\//.test(location.pathname)') && await p.eval('window.__cw.length') >= 2);
      await press(); await sleep(300);
      await p.tap('dialog[open] [data-tback-keep]'); await sleep(900);
      ok('A15 "Keep running" leaves cook mode with the timer saved as kept', await p.eval('/\\/recipe\\/kanda-poha\\//.test(location.pathname) && !!(JSON.parse(localStorage.getItem("rasoi.timers.v1") || "{}")["kanda-poha"] || {})._keep'), await p.eval('location.pathname + " " + localStorage.getItem("rasoi.timers.v1")'));
      ok('A15 ... and the floating timer chip shows on the recipe', await until(p, '!!document.querySelector("[data-timer-chip=\\"kanda-poha\\"]")'));
      await p.tap('[data-timer-chip-stop]'); await sleep(200);
      // the other answer: Stop timer and leave
      await p.go2(PREFIX + '/cook/kanda-poha/'); await sleep(200);
      await p.tap('[data-cook-next]'); await sleep(200);
      await p.tap('[data-timer-toggle]', 0); await sleep(400);
      await press(); await sleep(300);
      await p.tap('dialog[open] [data-tback-stop]'); await sleep(900);
      ok('A15 "Stop timer and leave" leaves cook mode with nothing saved', await p.eval('!/\\/cook\\//.test(location.pathname) && !(JSON.parse(localStorage.getItem("rasoi.timers.v1") || "{}")["kanda-poha"])'), await p.eval('location.pathname + " " + localStorage.getItem("rasoi.timers.v1")'));
      // a kept timer never asks: back just leaves
      await p.go2(PREFIX + '/cook/kanda-poha/'); await sleep(200);
      await p.tap('[data-cook-next]'); await sleep(200);
      await p.tap('[data-timer-toggle]', 0); await sleep(300);
      await p.tap('[data-timer-keep]'); await sleep(300);
      const live = await p.eval('window.__cw.filter(w => { try { return !w.__dead; } catch (e) { return false; } }).length');
      await press(); await sleep(300);
      ok('A15 with "Keep running" already on, back does not ask', await p.eval('!document.querySelector("dialog[data-timer-back]") || !document.querySelector("dialog[data-timer-back]").open'), live);
      await p.eval('localStorage.removeItem("rasoi.timers.v1"); 1');
    }
    p.close();
  }

  server.close();
  console.log('v351-browser: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
