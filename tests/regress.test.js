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
