// Kitchen inventory screenshots at 390x844 (2x) into docs/screenshots/inventory-*.png, from the static build.
//   php tools/build_static.php && chromium --headless --remote-debugging-port=9222 about:blank &
//   node tools/screenshots_inventory.js [static-dir] [/rasoi-]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const USER = '1kg gobi, 1kg salt, 300gm chilli, 2 litre doodh, 12 ande, aadha kilo pyaz, 250 g paneer';
const STOCK = [['cauliflower', 1, 'kg'], ['potato', 2, 'kg'], ['onion', 500, 'g'], ['tomato', 1, 'kg'], ['green chilli', 300, 'g'], ['milk', 2, 'l'],
  ['egg', 12, 'pcs'], ['paneer', 250, 'g', 500], ['salt', 1, 'kg'], ['atta', 5, 'kg'], ['toor dal', 200, 'g', 500], ['ginger', 150, 'g'], ['coriander leaves', 1, 'bunch']];

async function shot(p, name, scrollSel) {
  await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  if (scrollSel) await p.eval(`(() => { const e = document.querySelector(${JSON.stringify(scrollSel)}); if (e) { e.scrollIntoView({ block: 'start' }); scrollBy(0, -80); } })()`);
  await sleep(400);
  const r = await p.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64'));
  console.log('wrote docs/screenshots/' + name);
}
const seed = `(() => { const now = new Date().toISOString(); localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ basics: true, items: ${JSON.stringify(STOCK)}.map((s, i) => ({ id: "s" + i, key: s[0], name: s[0], qty: s[1], unit: s[2], low: s[3] ? { qty: s[3], unit: "g" } : null, updated: now })) })); })()`;
const ready = async p => { for (let i = 0; i < 40; i++) { if (await p.eval('(document.querySelector("[data-kitchen]") || {}).getAttribute && document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"')) return; await sleep(100); } };

(async () => {
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;

  const p = await openPage(BASE);
  await p.go(PREFIX + '/inventory/', 390, 844);
  await p.eval(seed);
  await p.go(PREFIX + '/inventory/', 390, 844); await ready(p);
  await shot(p, 'inventory-kitchen-mobile.png', '.kitchen-stock');
  await p.eval(`document.querySelector("[data-kq-input]").value = ${JSON.stringify(USER)}; document.querySelector("[data-kq-form] button[type=submit]").click()`);
  await shot(p, 'inventory-quickadd-mobile.png', '[data-kq-preview]');
  await p.go(PREFIX + '/recipe/aloo-gobi/', 390, 844);
  await sleep(300);
  await p.eval('document.querySelector("[data-cooked]").click()');
  await sleep(800);
  await shot(p, 'inventory-cook-sheet-mobile.png');
  await p.eval('document.querySelector("[data-ksheet]").close()');
  await shot(p, 'inventory-recipe-status-mobile.png', '.ingredients');
  await p.go(PREFIX + '/', 390, 844);
  await sleep(1200);
  await p.eval('scrollTo(0, 120)');
  await shot(p, 'inventory-home-cards-mobile.png');
  await p.eval('localStorage.setItem("rasoi.lang", "hi")');
  await p.go(PREFIX + '/inventory/', 390, 844); await ready(p);
  await shot(p, 'inventory-kitchen-hindi-mobile.png');
  p.close();

  const d = await openPage(BASE, { dark: true });
  await d.go(PREFIX + '/inventory/', 390, 844);
  await d.eval(seed);
  await d.go(PREFIX + '/inventory/', 390, 844); await ready(d);
  await shot(d, 'inventory-kitchen-dark-mobile.png', '.kitchen-stock');
  await d.go(PREFIX + '/recipe/aloo-gobi/', 390, 844);
  await sleep(300);
  await d.eval('document.querySelector("[data-cooked]").click()');
  await sleep(800);
  await shot(d, 'inventory-cook-sheet-dark-mobile.png');
  d.close();
  server.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
