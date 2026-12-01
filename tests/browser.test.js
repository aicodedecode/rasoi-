// End-to-end browser checks over the Chrome DevTools Protocol (Node 22+, no npm packages).
//   chromium --headless --remote-debugging-port=9222 about:blank &
//   node tests/browser.test.js http://127.0.0.1:8000
'use strict';
const BASE = process.argv[2] || 'http://127.0.0.1:8000';
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open() {
  const t = await (await fetch(CDP + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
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
    async go(path, w = 390, h = 900) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      await send('Page.navigate', { url: BASE + path });
      for (let i = 0; i < 60; i++) { await sleep(100); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(150);
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
      return r.result.result.value;
    },
    click: sel => page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`),
    close: () => ws.close(),
  };
  return page;
}

(async () => {
  const p = await open();
  // --- catalogue + favourites
  await p.go('/index.php');
  await p.eval('localStorage.clear()');
  await p.go('/index.php');
  ok('no horizontal overflow on catalogue (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'), await p.eval('document.documentElement.scrollWidth'));
  ok('cards rendered', (await p.eval('document.querySelectorAll(".rcard").length')) === 29);
  await p.click('[data-save="1"]');
  ok('heart toggles aria-pressed', await p.eval('document.querySelector(\'[data-save="1"]\').getAttribute("aria-pressed")') === 'true');
  ok('favourite stored', await p.eval('localStorage.getItem("rasoi.saved.v1")') === '[1]');
  await p.go('/index.php?saved=1');
  ok('saved view shows only favourites', await p.eval('[...document.querySelectorAll(".rcard")].filter(c=>!c.hidden).length') === 1);
  await p.click('[data-save="1"]');
  ok('saved view empty state', await p.eval('!document.querySelector("[data-saved-empty]").hidden'));

  // --- recipe: scaler + list
  await p.go('/recipe.php?r=pav-bhaji');
  ok('no horizontal overflow on recipe (390px)', await p.eval('document.documentElement.scrollWidth <= innerWidth'), await p.eval('document.documentElement.scrollWidth'));
  const firstQty = () => p.eval('document.querySelector("[data-qty-for]").textContent');
  ok('base qty', (await firstQty()) === '3', await firstQty());
  await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]'); await p.click('[data-scale="1"]');
  ok('scaled to 8 servings', (await p.eval('document.querySelector("[data-servings-num]").textContent')) === '8');
  ok('qty doubled', (await firstQty()) === '6', await firstQty());
  ok('cook link carries servings', (await p.eval('document.querySelector("[data-cook-link]").getAttribute("href")')).includes('servings=8'));
  await p.eval('document.querySelector("[data-list-toggle]").click()');
  ok('tick adds to list', (await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length')) === 1);
  ok('nav count shows 1', (await p.eval('document.querySelector("[data-list-count]").textContent')) === '1');
  await p.click('[data-add-all]');
  ok('add all', (await p.eval('JSON.parse(localStorage.getItem("rasoi.list.v1")).items.length')) === 14);
  await p.eval('document.querySelector("details.buy").open = true');
  ok('buy menu has 5 stores', (await p.eval('document.querySelector("details.buy[open] .buy-menu").children.length')) === 5);
  ok('buy links open in new tab safely', await p.eval('[...document.querySelectorAll(".store")].every(a=>a.target==="_blank" && a.rel.includes("noopener"))'));
  await p.go('/recipe.php?r=chole');
  await p.click('[data-add-all]');

  // --- list: merged
  await p.go('/list.php');
  ok('no horizontal overflow on list', await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  const onion = await p.eval('[...document.querySelectorAll(".shop-item")].map(li=>li.textContent).find(t=>/Onions/.test(t))');
  ok('onions merged across Pav Bhaji (4 for 8) + Chole (2)', /^6(?!\d)/.test(onion.trim()) && /Pav Bhaji/.test(onion) && /Chole/.test(onion), onion);
  const wa = await p.eval('document.querySelector("[data-share]").href');
  ok('WhatsApp link', wa.startsWith('https://wa.me/?text=Shopping%20list'), wa.slice(0, 60));
  await p.eval('document.querySelector(".shop-item input").click()');
  ok('got-it tick persists', await p.eval('document.querySelector(".shop-item").classList.contains("is-got")'));
  ok('XSS-safe rendering (no injected elements)', await p.eval('(() => { const d = JSON.parse(localStorage.getItem("rasoi.list.v1")); d.items.push({id:"x:1",recipeId:999,recipeTitle:"<img src=x onerror=window.__pwn=1>",recipeSlug:"x",name:"<b>evil</b>",qty:1,unit:""}); localStorage.setItem("rasoi.list.v1", JSON.stringify(d)); return true; })()'));
  await p.go('/list.php');
  ok('injected markup shown as text', await p.eval('!window.__pwn && !document.querySelector(".shop-list b") && document.body.textContent.includes("<b>evil</b>")'));

  // --- cook mode
  await p.go('/cook.php?r=masala-chai&servings=2');
  ok('only first screen visible', await p.eval('[...document.querySelectorAll("[data-screen]")].filter(s=>!s.hidden).length') === 1);
  ok('position label', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Get ready');
  await p.click('[data-cook-next]');
  ok('step 1 shown', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Step 1 of 4');
  ok('progress bar moves', await p.eval('document.querySelector("[data-progress]").getAttribute("aria-valuenow")') === '1');
  await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-toggle]\').click()');
  await sleep(1300);
  const read = await p.eval('document.querySelector(\'[data-screen="1"] [data-timer-read]\').textContent');
  ok('timer counts down', read === '1:59' || read === '1:58', read);
  await p.click('[data-cook-next]');
  await sleep(400);
  ok('running timer pill visible on other step', await p.eval('!document.querySelector("[data-running-timers]").hidden'));
  await p.eval('document.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight"}))');
  await p.click('[data-cook-next]');
  ok('next becomes Finish on last step', /Finish/.test(await p.eval('document.querySelector("[data-cook-next]").textContent')));
  await p.click('[data-cook-next]');
  ok('finished screen', await p.eval('!document.querySelector(".cook-finish").hidden && document.querySelector("[data-cook-pos]").textContent === "Finished"'));
  ok('serving tips on finish', await p.eval('document.querySelector(".cook-finish .serve").textContent.includes("Plating")'));
  await p.click('[data-cook-prev]');
  ok('back works', await p.eval('document.querySelector("[data-cook-pos]").textContent') === 'Step 4 of 4');

  // --- desktop overflow checks
  for (const path of ['/index.php', '/recipe.php?r=hyderabadi-chicken-dum-biryani', '/list.php', '/cook.php?r=pav-bhaji', '/admin/login.php']) {
    await p.go(path, 1280, 900);
    ok('no overflow at 1280: ' + path, await p.eval('document.documentElement.scrollWidth <= innerWidth'));
  }
  // --- console errors / CSP violations
  const errs = p.events.filter(e => (e.method === 'Runtime.exceptionThrown') || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/favicon/.test(e.params.entry.url || '')));
  ok('no JS errors or CSP violations', errs.length === 0, errs.slice(0, 3).map(e => e.params.entry ? e.params.entry.text : e.params.exceptionDetails.text));

  await p.eval('localStorage.clear()');
  p.close();
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
