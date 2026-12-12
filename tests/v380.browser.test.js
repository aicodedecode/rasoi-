// v3.8 "simplified": a visible-control budget per screen, collapsible sections, ⋯ menus and sheets that close with
// Esc / Android back / a tap elsewhere, Hindi labels, dark-mode contrast and 44 px targets. 390x844, touch, real taps.
//   php tools/build_static.php && node tests/v380.browser.test.js [static-dir] [/rasoi-] [group]
// groups: budget folds close hindi dark touch (default all; run one group per call to stay well under two minutes)
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep, contrast } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
const run = g => !ONLY || ONLY === g;
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (process.env.V) console.log('   ', cond ? 'ok' : 'FAIL', name); if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const until = async (p, expr, ms = 4000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };

// Android's back button / gesture asks the page's close watchers first (Chromium CloseWatcher): record them so the
// test can press "back" with requestClose(), which is what the system back does.
const WATCH = `(() => { window.__cw = []; if (!window.CloseWatcher) return; const C = window.CloseWatcher;
  window.CloseWatcher = function (o) { const w = new C(o); window.__cw.push(w); return w; }; window.CloseWatcher.prototype = C.prototype; })();`;

async function page(BASE, { lang = 'en', dark = false } = {}) {
  const p = await openPage(BASE, { dark });
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const feats = [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }];
  if (dark) feats.push({ name: 'prefers-color-scheme', value: 'dark' });
  await p.send('Emulation.setEmulatedMedia', { features: feats });
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH + `try{localStorage.setItem("rasoi.lang","${lang}");localStorage.setItem("rasoi.saved.v1","[1,2,3]")}catch(e){}` });
  p.go2 = u => p.go(u, 390, 844);
  const centre = sel => `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[IDX]; if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`;
  p.tap = async (sel, idx = 0) => {
    const has = await p.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(x => x.getClientRects().length)[${idx}]; if (!e) return false; e.scrollIntoView({ block: 'center' }); return true; })()`);
    if (!has) return false;
    await sleep(350);   // let a smooth scroll settle: a touch sent mid-scroll is never acknowledged over CDP
    const r = await p.eval(centre(sel).replace('IDX', idx));
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    return true;
  };
  p.tapAt = async (x, y) => { await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(250); };
  p.esc = async () => { for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(250); };
  p.back = async () => { await p.eval('(window.__cw[window.__cw.length - 1] || { requestClose() {} }).requestClose(); 1'); await sleep(250); };
  return p;
}

const VIS = `const vis = e => { if (!e.getClientRects().length) return false; if (e.checkVisibility && !e.checkVisibility({ checkVisibilityCSS: true })) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return false; if (e.closest('dialog:not([open]),[hidden],template')) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };`;
const CTL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],label.ochip';

// Screens and their budgets: visible controls in <main> (whole page / above the 844 px fold) and chips. Ceilings are
// the v3.8 counts; v3.7.1 had home 66/21 (13 chips), recipe 66/8, kitchen 14/6, planner 31/13, saved 20/18 (13 chips),
// profile 91/22 (49 chips) — work/v380/audit-before.json.
const SCREENS = [
  ['home', '/', 60, 19, 6], ['recipe', '/recipe/palak-paneer/', 47, 11, 0], ['kitchen', '/inventory/', 8, 6, 0], ['planner', '/planner/', 30, 14, 0],
  ['list', '/list/', 2, 2, 0], ['saved', '/saved/', 8, 8, 0], ['scan', '/scan/', 2, 2, 0], ['profile', '/profile/', 22, 19, 7],
];

// English v3.8 labels that must never show in Hindi mode
const EN38 = ['What can I cook?', 'Scan fridge', 'Plan week', 'More filters', 'About this dish', 'Swaps & tips', 'Tick what you have', 'How it works', 'Tips & privacy',
  'History & backup', 'Pick a dish for each meal', 'The basics', 'Foods to avoid', 'Taste & health', 'App settings', 'Start here', 'Home-style recipes'];

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;

  // ---------------------------------------------------------------- V1: visible-control budget per screen (en + hi)
  if (run('budget')) {
    for (const lang of ['en', 'hi']) {
      const p = await page(BASE, { lang });
      for (const [name, url, maxAll, maxFold, maxChips] of SCREENS) {
        await p.go2(PREFIX + url); await sleep(500);
        const m = await p.eval(`(() => { ${VIS} const root = document.querySelector('main') || document.body;
          const c = [...root.querySelectorAll(${JSON.stringify(CTL)})].filter(vis);
          return { all: c.length, fold: c.filter(e => e.getBoundingClientRect().top + scrollY < 844).length, chips: [...root.querySelectorAll('[class*=chip]')].filter(vis).length,
            menusOpen: document.querySelectorAll('details.menu[open], details.buy[open]').length, foldsOpen: document.querySelectorAll('details.fold[open]').length }; })()`);
        ok(`V1 ${lang} ${name}: at most ${maxAll} visible controls, ${maxFold} above the fold`, m.all <= maxAll && m.fold <= maxFold, m);
        ok(`V1 ${lang} ${name}: at most ${maxChips} chips`, m.chips <= maxChips, m);
        ok(`V1 ${lang} ${name}: every ⋯ menu and section starts closed`, m.menusOpen === 0 && m.foldsOpen === 0, m);
      }
      // home: three entry tiles, four quick chips + "More filters" that opens the full filter sheet
      await p.go2(PREFIX + '/');
      const h = await p.eval(`(() => { ${VIS} return { tiles: [...document.querySelectorAll('nav.entry a.entry-card')].filter(vis).length,
        chips: [...document.querySelectorAll('nav.quick a.qchip')].filter(vis).length, more: [...document.querySelectorAll('.qchip-more')].filter(vis).length }; })()`);
      ok(`V2 ${lang} home: three entry tiles, at most five quick chips and one More filters`, h.tiles === 3 && h.chips <= 5 && h.more === 1, h);
      await p.tap('.qchip-more');
      ok(`V2 ${lang} More filters opens the filter sheet`, await until(p, '!!document.querySelector("#filters-sheet[open]")'));
      p.close();
    }
  }

  // ---------------------------------------------------------------- F: collapsible sections open and close with a tap
  if (run('folds')) {
    const p = await page(BASE);
    for (const [url, n] of [['/recipe/palak-paneer/', 3], ['/inventory/', 2], ['/profile/', 3]]) {
      await p.go2(PREFIX + url); await sleep(300);
      const folds = await p.eval('document.querySelectorAll("main details.fold").length');
      ok(`F1 ${url}: ${n} collapsible sections, all closed`, folds === n && await p.eval('document.querySelectorAll("main details.fold[open]").length') === 0, folds);
      for (let i = 0; i < folds; i++) {
        const st = i => `(() => { const d = document.querySelectorAll('main details.fold')[${i}], b = d.querySelector('.fold-body'), s = d.querySelector('summary'); const r = b.getBoundingClientRect(), rs = s.getBoundingClientRect();
          return { open: d.open, body: b.checkVisibility() && r.height > 4, h: Math.round(rs.height), name: d.getAttribute('data-fold'), title: s.innerText.trim().slice(0, 30) }; })()`;
        const a = await p.eval(st(i));
        ok(`F2 ${url} ${a.name}: closed hides its content, title "${a.title}", 44 px header`, !a.open && !a.body && a.title.length > 1 && a.h >= 44, a);
        await p.tap('main details.fold > summary', i);
        const b = await p.eval(st(i));
        ok(`F3 ${url} ${a.name}: one tap opens it and shows the content`, b.open && b.body, b);
        await p.tap('main details.fold > summary', i);
        ok(`F4 ${url} ${a.name}: a second tap closes it`, !(await p.eval(st(i))).open);
      }
    }
    // a link to something inside a closed section opens that section
    await p.go2(PREFIX + '/inventory/#kh-title'); await sleep(400);
    ok('F5 /inventory/#kh-title opens History & backup', await p.eval('!!document.getElementById("kh-title").closest("details.fold[open]")'));
    // printing shows what the sections hold, and closes them again afterwards
    await p.go2(PREFIX + '/recipe/palak-paneer/'); await sleep(300);
    await p.eval('dispatchEvent(new Event("beforeprint")); 1');
    ok('F6 printing opens every section', await p.eval('document.querySelectorAll("details.fold:not([open])").length') === 0);
    await p.eval('dispatchEvent(new Event("afterprint")); 1');
    ok('F6 ... and closes them after', await p.eval('document.querySelectorAll("details.fold[open]").length') === 0);
    p.close();
  }

  // ---------------------------------------------------------------- C: ⋯ menus and sheets close by Esc, Android back and a tap elsewhere
  if (run('close')) {
    const hasCW = await (async () => { const p = await page(BASE); await p.go2(PREFIX + '/'); const r = await p.eval('!!window.CloseWatcher'); p.close(); return r; })();
    if (!hasCW) console.log('  (this Chromium has no CloseWatcher: Android back checks skipped)');
    const MENUS = [['/recipe/palak-paneer/', 'details.recipe-more'], ['/recipe/palak-paneer/', 'details.ing-more'], ['/inventory/', 'details.page-more'], ['/planner/', 'details.plan-more'], ['/planner/', 'details.meal-more']];
    for (const [url, sel] of MENUS) {
      if (process.env.V) console.log("  ..", url, sel);
      const p = await page(BASE);   // a fresh page per menu: a touch sent while the last page still scrolls is never acknowledged
      await p.go2(PREFIX + url); await sleep(300);
      if (sel === 'details.meal-more') {   // plan a dish first so a meal has its ⋯ menu
        await p.eval('(document.querySelector("[data-plan-fill]") || {}).click && document.querySelector("[data-plan-fill]").click(); 1');
        await until(p, `!!document.querySelector(${JSON.stringify(sel)})`);
      }
      const isOpen = `[...document.querySelectorAll(${JSON.stringify(sel)})].some(d => d.open)`;
      const href = await p.eval('location.href');
      ok(`C0 ${url} ${sel} is there`, await p.eval(`!!document.querySelector(${JSON.stringify(sel)})`));
      await p.tap(sel + ' > summary');
      const vis = await p.eval(`(() => { const d = [...document.querySelectorAll(${JSON.stringify(sel)})].find(d => d.open); if (!d) return null; const l = d.querySelector('.menu-list').getBoundingClientRect(), nav = document.querySelector('.bnav');
        const navTop = nav && nav.getClientRects().length ? nav.getBoundingClientRect().top : innerHeight; return { top: Math.round(l.top), bottom: Math.round(l.bottom), navTop: Math.round(navTop), w: Math.round(l.width), right: Math.round(l.right) }; })()`);
      ok(`C1 ${url} ${sel}: one tap opens it, fully on screen and above the tab bar`, vis && vis.top >= 0 && vis.bottom <= vis.navTop && vis.right <= 390 && vis.w > 100, vis);
      await p.esc();
      ok(`C2 ${url} ${sel}: Esc closes it`, !(await p.eval(isOpen)));
      ok(`C2 ${url} ${sel}: ... and puts focus back on its ⋯ button`, await p.eval(`!!document.activeElement && document.activeElement.matches(${JSON.stringify(sel + ' > summary')})`));
      if (hasCW) {
        await p.tap(sel + ' > summary');
        ok(`C3 ${url} ${sel}: reopens and registers a close watcher`, await p.eval(isOpen) && await p.eval('window.__cw.length') >= 1);
        await p.back();
        ok(`C3 ${url} ${sel}: Android back closes it and stays on the page`, !(await p.eval(isOpen)) && await p.eval('location.href') === href);
      }
      await p.tap(sel + ' > summary');
      await p.tapAt(195, 70);   // the header, away from any menu
      ok(`C4 ${url} ${sel}: a tap elsewhere closes it`, !(await p.eval(isOpen)));
      p.close();
    }
    // only one menu open at a time
    {
      const p = await page(BASE);
      await p.go2(PREFIX + '/recipe/palak-paneer/'); await sleep(300);
      await p.tap('details.ing-more > summary', 0);
      await p.tap('details.ing-more > summary', await p.eval('document.querySelectorAll("details.ing-more").length - 1'));   // well below the first (an open menu covers the next rows)
      ok('C5 opening a second menu closes the first', await p.eval('document.querySelectorAll("details.menu[open]").length') === 1 && await p.eval('[...document.querySelectorAll("details.ing-more")].pop().open'));
      p.close();
    }
    // sheets: home filters, planner dish picker (Esc is the close request Android back sends to a modal <dialog>)
    for (const [url, opener, sheet] of [['/', '[data-filters-open]', '#filters-sheet'], ['/planner/', '[data-week] .meal-pick', 'dialog[data-pick-sheet]']]) {
      const p = await page(BASE);
      await p.go2(PREFIX + url); await sleep(300);
      const href = await p.eval('location.href');
      await p.tap(opener);
      ok(`C6 ${url} ${sheet} opens`, await until(p, `!!document.querySelector(${JSON.stringify(sheet + '[open]')})`));
      await p.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur(); 1');   // Esc in a filled search box would clear it first
      await p.esc();
      ok(`C6 ${url} ${sheet}: Esc / back closes it and stays on the page`, await until(p, `!document.querySelector(${JSON.stringify(sheet + '[open]')})`) && await p.eval('location.href') === href);
      p.close();
    }
  }

  // ---------------------------------------------------------------- H: Hindi labels on every simplified screen
  if (run('hindi')) {
    const p = await page(BASE, { lang: 'hi' });
    for (const [name, url] of SCREENS) {
      await p.go2(PREFIX + url); await sleep(400);
      const m = await p.eval(`(() => { const t = (document.querySelector('main') || document.body).innerText;
        const labels = [...document.querySelectorAll('main details.fold > summary, main details.menu > summary, nav.entry a, .qchip-more')].map(e => e.innerText.trim() || e.getAttribute('aria-label') || '');
        return { lang: document.documentElement.lang, leaks: ${JSON.stringify(EN38)}.filter(s => t.includes(s)), notHi: labels.filter(l => !/[\\u0900-\\u097F]/.test(l)), n: labels.length }; })()`);
      ok(`H1 hi ${name}: <html lang=hi>, no English v3.8 labels`, /^hi\b/.test(m.lang) && m.leaks.length === 0, m);
      ok(`H2 hi ${name}: every section title, ⋯ button and entry tile reads in Hindi`, m.notHi.length === 0, m.notHi);
    }
    // an opened menu's items are Hindi too
    await p.go2(PREFIX + '/recipe/palak-paneer/'); await sleep(300);
    await p.tap('details.recipe-more > summary');
    const items = await p.eval('[...document.querySelectorAll("details.recipe-more[open] .menu-list a, details.recipe-more[open] .menu-list button")].filter(e => e.getClientRects().length).map(e => e.innerText.trim()).filter(t => t && !/[\\u0900-\\u097F]/.test(t))');
    ok('H3 hi recipe ⋯ menu items are in Hindi', items.length === 0, items);
    p.close();
  }

  // ---------------------------------------------------------------- D: dark-mode contrast of the new pieces
  if (run('dark')) {
    const p = await page(BASE, { dark: true });
    const CHECK = `(() => { ${VIS}
      const bg = e => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; const a = c.match(/[\\d.]+/g); if (a && (a.length < 4 || +a[3] > 0.5)) return c; } return getComputedStyle(document.body).backgroundColor; };
      const out = [];
      document.querySelectorAll(SEL).forEach(e => { if (!vis(e)) return; const s = getComputedStyle(e); const fs = parseFloat(s.fontSize), bold = +s.fontWeight >= 700;
        const need = (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5; out.push([e.className || e.tagName, (e.textContent || '').trim().slice(0, 20), s.color, bg(e), need]); });
      return out; })()`;
    const screens = [
      ['/', 'nav.entry .entry-name, nav.entry .entry-sub, .qchip, .lede, .rcount, h1'],
      ['/recipe/palak-paneer/', 'details.fold .fold-title, .ing-hint, h1, details.menu > summary, details.recipe-more .menu-list a, details.recipe-more .menu-list button'],
      ['/inventory/', 'details.fold .fold-title, .lede, h1, details.page-more .menu-list a, details.page-more .menu-list button'],
      ['/planner/', '.lede, h1, details.plan-more .menu-list a, details.plan-more .menu-list button, .meal-pick'],
      ['/profile/', 'details.fold .fold-title, .lede, h1'],
    ];
    for (const [url, sel] of screens) {
      await p.go2(PREFIX + url); await sleep(400);
      const menu = await p.eval('(() => { const d = document.querySelector("main details.menu:not(.ing-more)"); if (d) d.open = true; return !!d; })()');
      if (menu) await sleep(150);
      const r = (await p.eval(CHECK.replace('SEL', JSON.stringify(sel)))).map(x => [...x, Math.round(contrast(x[2], x[3]) * 100) / 100]);
      const bad = r.filter(x => x[5] < x[4]);
      ok(`D1 dark ${url}: ${r.length} labels meet WCAG AA contrast`, r.length >= 3 && bad.length === 0, bad);
      ok(`D1 dark ${url}: the page is dark`, contrast(await p.eval('getComputedStyle(document.body).backgroundColor'), 'rgb(0, 0, 0)') < 3);
    }
    p.close();
  }

  // ---------------------------------------------------------------- T: 44 px targets, menus open included (en + hi)
  if (run('touch')) {
    for (const lang of ['en', 'hi']) {
      const p = await page(BASE, { lang });
      const small = [];
      for (const [name, url] of SCREENS) {
        await p.go2(PREFIX + url); await sleep(400);
        if (name === 'planner') { await p.eval('document.querySelector("[data-plan-fill]").click(); 1'); await until(p, '!!document.querySelector("details.meal-more")'); }
        // look at each ⋯ menu's items too (one at a time: only one may be open)
        const menus = await p.eval('document.querySelectorAll("main details.menu, main details.buy").length');
        for (let i = 0; i <= Math.min(menus, 3); i++) {
          if (i > 0) await p.eval(`(() => { document.querySelectorAll('details[open]:not(.fold)').forEach(d => d.open = false); const d = document.querySelectorAll('main details.menu, main details.buy')[${i - 1}]; d.open = true; return 1; })()`);
          await sleep(120);
          const s = await p.eval(`(() => { ${VIS} return [...document.querySelectorAll('main :is(${CTL}), header :is(a[href],button), .bnav a')].filter(vis)
            .filter(e => !e.closest('p, li.ing, .prose, .credit, figcaption, .fine'))
            .map(e => { const b = e.getBoundingClientRect(), l = e.closest('label') || (e.id && document.querySelector('label[for="' + e.id + '"]')); const lb = l && l.getBoundingClientRect();
              const big = (b.width >= 44 && b.height >= 44) || (lb && lb.width >= 44 && lb.height >= 44); return big ? null : [(e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 30), Math.round(b.width), Math.round(b.height)]; }).filter(Boolean); })()`);
          s.forEach(x => small.push(name + ' ' + x.join(' ')));
        }
      }
      const uniq = [...new Set(small)];
      ok(`T1 ${lang}: every control is at least 44 x 44 px on every screen (menus open)`, uniq.length === 0, uniq.slice(0, 12));
      p.close();
    }
  }

  server.close();
  console.log(`v380-browser${ONLY ? ' ' + ONLY : ''}: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
