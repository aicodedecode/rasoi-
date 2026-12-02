// Regenerate docs/screenshots/*.png from a running instance over the Chrome DevTools Protocol (Node 22+).
//   chromium --headless --remote-debugging-port=9222 about:blank &
//   node tools/screenshots.js http://127.0.0.1:8000 [only-this-name]
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8000';
const ONLY = process.argv[3] || '';
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open() {
  const t = await (await fetch(CDP + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  return {
    send,
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result.result && r.result.result.value; },
    async go(p, w, h, dark) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 600 ? 2 : 1, mobile: w < 600 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
      await send('Page.navigate', { url: BASE + p });
      for (let i = 0; i < 60; i++) { await sleep(100); if (await this.eval('document.readyState') === 'complete') break; }
      await sleep(500);
    },
    async shot(name, full) {
      const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
      console.log('wrote', name + '.png');
    },
    close: () => ws.close(),
  };
}

const SHOTS = [
  // name, path, width, height, setup (JS run before the shot), dark
  ['catalogue-desktop', '/', 1280, 900, 'localStorage.clear(); localStorage.setItem("rasoi.lang","en")'],
  ['catalogue-mobile', '/index.php?tag=jain', 390, 844, ''],
  ['recipe-desktop', '/recipe/paneer-butter-masala', 1280, 900, 'RasoiLang.set("en")'],
  ['recipe-nutrition-desktop', '/recipe/kosha-mangsho', 1280, 900, 'RasoiLang.set("en"); document.querySelector("[data-nutrition]").scrollIntoView({block:"start"}); scrollBy(0,-90)'],
  ['recipe-hindi-mobile', '/recipe/masala-dosa', 390, 844, 'RasoiLang.set("hi")'],
  ['recipe-dark-mobile', '/recipe/shorshe-maach', 390, 844, 'RasoiLang.set("en")', true],
  ['pantry-mobile', '/pantry.php', 390, 844, 'localStorage.setItem("rasoi.lang","en"); localStorage.setItem("rasoi.pantry.v1", JSON.stringify({have:["paneer","tomato","onion","cream","cashews","butter"],basics:true}))', false, true],
  ['pantry-desktop', '/pantry.php', 1280, 900, 'localStorage.setItem("rasoi.pantry.v1", JSON.stringify({have:["rice","urad dal","coconut","green chilli","curry leaves","toor dal","tamarind"],basics:true}))', false, true],
  ['planner-desktop', '/planner.php', 1280, 900, 'localStorage.setItem("rasoi.plan.v1", JSON.stringify({slots:{"0:breakfast":[{id:44,servings:4}],"0:dinner":[{id:4,servings:3}],"1:lunch":[{id:2,servings:4}],"2:breakfast":[{id:27,servings:3}],"2:dinner":[{id:30,servings:4}],"3:dinner":[{id:78,servings:4}],"4:breakfast":[{id:13,servings:4}],"5:lunch":[{id:19,servings:5}],"6:breakfast":[{id:6,servings:4}]}}))', false, true],
  ['list-mobile', '/planner.php', 390, 844, 'document.querySelector("[data-plan-list]").click()', false, false],   // the planned week as a list
  ['reviews-desktop', '/recipe/butter-chicken#reviews', 1280, 900, 'document.getElementById("reviews").scrollIntoView()'],
  ['cook-mode-mobile', '/cook/masala-chai?servings=2', 390, 844, 'document.querySelector("[data-cook-next]").click()'],
  ['finished-mobile', '/cook/pav-bhaji', 390, 844, 'for (let i=0;i<8;i++) document.querySelector("[data-cook-next]").click()'],
  ['admin-dashboard-desktop', '/admin/dashboard.php', 1280, 900, ''],
  ['admin-csv-desktop', '/admin/csv.php', 1280, 900, ''],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const p = await open();
  if (process.env.ADMIN_COOKIE) {
    const [name, value] = process.env.ADMIN_COOKIE.split('=');
    await p.send('Network.enable');
    await p.send('Network.setCookie', { name, value, url: BASE + '/admin/' });
  }
  for (const [name, url, w, h, setup, dark, reload] of SHOTS) {
    if (ONLY && name !== ONLY) continue;
    await p.go(url, w, h, dark);
    if (setup) { await p.eval(setup); await sleep(1200); }
    if (reload) { await p.go(url, w, h, dark); }
    await p.shot(name);
  }
  p.close();
})().catch(e => { console.error(e); process.exit(1); });
