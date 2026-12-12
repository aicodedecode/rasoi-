// v3.6.1: ingredient rows line up when the name wraps (checkbox, amount and the first line of the name share one line),
// and nothing at the bottom of the recipe hides behind the phone tab bar. Touch emulation, coarse pointer.
//   php tools/build_static.php && node tests/v361.browser.test.js [static-dir] [/rasoi-] [group]
// groups: rows (recipe en/hi x 360/390/430 x light/dark, scaled amounts, cook mode, shopping list), nav; default all.
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
const SLUG = 'aloo-paratha', TOL = 4;
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (process.env.V) console.log('  ' + (cond ? 'ok ' : 'NO ') + name); if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };

async function page(BASE, lang, dark) {
  const p = await openPage(BASE, { dark });
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const feats = [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }];
  if (dark) feats.push({ name: 'prefers-color-scheme', value: 'dark' });
  await p.send('Emulation.setEmulatedMedia', { features: feats });
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('rasoi.lang','${lang}')}catch(e){}` });
  return p;
}

// Per visible row: checkbox box, first-line box of the amount and of the name (Range rects of the visible text).
const MEASURE = (row, box, qty, name) => `(() => {
  const vis = e => e && e.getClientRects().length;
  const first = el => { const rs = []; const walk = n => { if (n.nodeType === 3 && n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 0) rs.push(x); } else if (n.nodeType === 1 && vis(n)) n.childNodes.forEach(walk); }; walk(el);
    if (!rs.length) return null; const top = Math.min(...rs.map(r => r.top)); const line = rs.filter(r => r.top < top + 4); return { top, bottom: Math.max(...line.map(r => r.bottom)), lines: new Set(rs.map(r => Math.round(r.top))).size }; };
  return [...document.querySelectorAll(${JSON.stringify(row)})].filter(vis).map(li => {
    const b = li.querySelector(${JSON.stringify(box)}), q = li.querySelector(${JSON.stringify(qty)}), n = li.querySelector(${JSON.stringify(name)});
    if (!b || !q || !n) return null;
    const br = b.getBoundingClientRect(), qa = first(q), na = first(n);
    if (!qa || !na) return null;
    const nc = (na.top + na.bottom) / 2, qc = (qa.top + qa.bottom) / 2;
    return { text: li.innerText.replace(/\\s+/g, ' ').slice(0, 40), lines: na.lines, boxTop: br.top, boxMid: br.top + br.height / 2, qTop: qa.top, qMid: qc, nTop: na.top, nMid: nc,
      btn: [...li.querySelectorAll('.list-btn, details.buy > summary')].filter(vis).filter(x => !x.checkVisibility || x.checkVisibility({ contentVisibilityAuto: true })).map(x => { const r = x.getBoundingClientRect(); return { mid: r.top + r.height / 2, h: r.height, w: r.width }; }),
      boxTap: (() => { const l = li.querySelector('label'); const r = l ? l.getBoundingClientRect() : br; return r.height; })() };
  }).filter(Boolean);
})()`;

function checkRows(tag, rows, opts = {}) {
  ok(tag + ': rows measured', rows.length >= 5, rows.length);
  ok(tag + ': has wrapped (2+ line) rows', !opts.needWrap || rows.some(r => r.lines >= 2), rows.map(r => r.lines));
  // stacked (shopping list on phones: the amount is a small line above the name): checkbox lines up with that first line
  const bad = opts.stacked
    ? rows.filter(r => Math.abs(r.boxMid - r.qMid) > TOL || Math.abs(r.boxTop - r.qTop) > TOL || r.nTop < r.qTop + 8)
    : rows.filter(r => Math.abs(r.qTop - r.nTop) > TOL || Math.abs(r.boxTop - r.nTop) > TOL || Math.abs(r.boxMid - r.nMid) > TOL);
  ok(tag + ': checkbox, amount and first line of the name line up (≤' + TOL + 'px)', bad.length === 0, bad.slice(0, 3));
  if (opts.btnMid) { const bb = rows.filter(r => r.btn.some(x => Math.abs(x.mid - (opts.stacked ? r.qMid : r.nMid)) > 12 || x.h < 44)); ok(tag + ': Buy is 44px on the first line', bb.length === 0, bb.slice(0, 2)); }
  if (opts.buttons) {
    const bb = rows.filter(r => r.btn.length && r.btn.some(x => Math.abs(x.mid - r.nMid) > 12 || x.h < 44 || x.w < 44));
    ok(tag + ': Add/Buy are 44px and sit on the first line', bb.length === 0, bb.slice(0, 2));
    ok(tag + ': label tap target ≥ 44px', rows.every(r => r.boxTap >= 44), rows.map(r => r.boxTap));
  }
}

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const run = g => !ONLY || ONLY === g;

  if (run('rows')) {
    for (const lang of ['en', 'hi']) for (const dark of [false, true]) {
      const p = await page(BASE, lang, dark);
      for (const w of [360, 390, 430]) {
        await p.go(PREFIX + '/recipe/' + SLUG + '/', w, 844);
        const rows = await p.eval(MEASURE('.ing-list .ing', '.ing-tick', '.ing-qty', '.ing-name'));
        // v3.8: one ⋯ per row (list + buy) leaves the names more room, so Hindi at 430 px no longer wraps
        checkRows(`recipe ${lang} ${dark ? 'dark' : 'light'} ${w}`, rows, { needWrap: !(lang === 'hi' && w >= 430), buttons: true });
      }
      if (!dark) {
        // servings scaled so amounts become fractions like "1½ cups"
        await p.go(PREFIX + '/recipe/' + SLUG + '/', 390, 844);
        await p.click('[data-scale="1"]'); await sleep(150); await p.click('[data-scale="1"]'); await sleep(250);
        const qs = await p.eval(`[...document.querySelectorAll('.ing-qty')].filter(e=>e.getClientRects().length).map(e=>e.innerText).join('|')`);
        ok(`scaled ${lang}: fractional amounts present`, /[½¼¾⅓⅔]/.test(qs), qs);
        checkRows(`recipe scaled ${lang}`, await p.eval(MEASURE('.ing-list .ing', '.ing-tick', '.ing-qty', '.ing-name')), { buttons: true });
        // cook mode mise en place
        await p.go(PREFIX + '/cook/' + SLUG + '/', 390, 844);
        checkRows(`cook ${lang}`, await p.eval(MEASURE('.mise li', '.form-check-input', '.ing-qty', '.ing-qty + span')));
        // shopping list built from the recipe
        await p.go(PREFIX + '/recipe/' + SLUG + '/', 390, 844);
        await p.click('[data-add-all]'); await sleep(300);
        await p.go(PREFIX + '/list/', 390, 844);
        checkRows(`list ${lang}`, await p.eval(MEASURE('.shop-item', '.form-check-input', '.ing-qty', '.shop-name')), { stacked: true, btnMid: true });
      }
      p.close();
    }
  }

  if (run('nav')) {
    const p = await page(BASE, 'en', false);
    await p.go(PREFIX + '/recipe/' + SLUG + '/', 390, 844);
    // scroll the ingredient footer ("Add the rest to list" / "I cooked this") to the bottom edge, the way the screenshot had it
    await p.eval(`(() => { const f = document.querySelector('.ingredients .panel-foot'); window.scrollTo(0, f.getBoundingClientRect().bottom + scrollY - innerHeight + 2); })()`); await sleep(200);
    const nav = await p.eval(`(() => { const n = document.querySelector('.main-nav'); const r = n.getBoundingClientRect(); const s = getComputedStyle(n, '::after');
      return { top: r.top, bottom: r.bottom, vh: innerHeight, pos: getComputedStyle(n).position, after: s.content !== 'none' && s.content !== '' ? { h: parseFloat(s.height), bg: s.backgroundColor } : null, bg: getComputedStyle(n).backgroundColor }; })()`);
    ok('nav: fixed tab bar on the bottom edge', nav.pos === 'fixed' && Math.abs(nav.bottom - nav.vh) < 1, nav);
    ok('nav: tab bar background continues below it (nothing shows through under it on edge-to-edge Android)', nav.after && nav.after.h >= 40 && nav.after.bg === nav.bg, nav);
    const alpha = c => { const m = c.match(/\/\s*([\d.]+)\)$/) || c.match(/rgba\([^)]*,\s*([\d.]+)\)$/); return m ? parseFloat(m[1]) : 1; };
    ok('nav: tab bar is opaque (page text under it does not show through)', alpha(nav.bg) === 1, nav.bg);
    // focusing / scrolling to the footer buttons brings them fully above the tab bar
    for (const sel of ['[data-add-all]', '.ingredients .panel-foot [data-cooked]']) {   // v3.8: "Open list" moved to the ⋯ menu
      await p.eval(`window.scrollTo(0, 0)`); await sleep(100);
      await p.eval(`document.querySelector(${JSON.stringify(sel)}).focus()`); await sleep(250);
      const r = await p.eval(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); const n = document.querySelector('.main-nav').getBoundingClientRect(); return { b: b.bottom, t: b.top, nav: n.top }; })()`);
      ok('nav: focused ' + sel + ' is not under the tab bar', r.b <= r.nav && r.t >= 0, r);
      await p.eval(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: 'end' })`); await sleep(150);
      const s = await p.eval(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); const n = document.querySelector('.main-nav').getBoundingClientRect(); return { b: b.bottom, nav: n.top }; })()`);
      ok('nav: scrollIntoView(end) ' + sel + ' stops above the tab bar', s.b <= s.nav + 0.5, s);
    }
    // at the very bottom of the page the footer content clears the tab bar
    await p.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(200);
    const end = await p.eval(`(() => { const els = [...document.querySelectorAll('main *, .site-footer *')].filter(e => e.getClientRects().length && !e.closest('.main-nav') && getComputedStyle(e).position !== 'fixed'); const last = Math.max(...els.map(e => e.getBoundingClientRect().bottom)); return { last, nav: document.querySelector('.main-nav').getBoundingClientRect().top }; })()`);
    ok('nav: end of page clears the tab bar', end.last <= end.nav + 1, end);
    p.close();
  }

  server.close();
  console.log(`v3.6.1 browser: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
