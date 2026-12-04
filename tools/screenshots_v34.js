// v3.4 screenshots at 390x844 (2x) into docs/screenshots/v34-*.png, from the static build.
//   php tools/build_static.php && chromium --headless --remote-debugging-port=9222 about:blank &
//   node tools/screenshots_v34.js [static-dir] [/rasoi-] [only-name]
// The scan-review shot runs the real on-device Mirage model (tests/.models/mirage.cact, fetched by
// tests/ai.browser.test.js) on tests/fixtures/scan/sabzi-mandi.jpg; without the model it shows the manual-picker
// fallback with the same photo.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const ONLY = process.argv[4] || '';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const MODELS = path.join(__dirname, '..', 'tests', '.models');
const PHOTO = path.join(__dirname, '..', 'tests', 'fixtures', 'scan', 'sabzi-mandi.jpg');
const want = n => !ONLY || ONLY === n;
const until = async (p, expr, ms = 5000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };

async function page(BASE) {
  const p = await openPage(BASE);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  p.go2 = async (u) => { await p.go(u, 390, 844); await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300); };
  p.tap = async (sel, idx = 0) => {
    const r = await p.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if (!e) return null; e.scrollIntoView({ block: 'center' });
      const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    if (!r) return false;
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return true;
  };
  p.shot = async (name) => {
    await sleep(350);
    const r = await p.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
    const over = await p.eval('document.documentElement.scrollWidth - innerWidth');
    console.log('wrote docs/screenshots/' + name + '.png' + (over > 0 ? `  (horizontal overflow ${over}px!)` : ''));
  };
  return p;
}
const day = n => `new Date(Date.now() + ${n} * 864e5).toISOString().slice(0, 10)`;
const SEED = `localStorage.setItem("rasoi.kitchen.v1", JSON.stringify({ basics: true, items: [
  { id: "s1", key: "spinach", name: "spinach", qty: 1, unit: "bunch", low: null, loc: "fridge", expires: ${day(1)}, updated: new Date().toISOString() },
  { id: "s2", key: "paneer", name: "paneer", qty: 200, unit: "g", low: null, loc: "fridge", expires: ${day(2)}, updated: new Date().toISOString() },
  { id: "s3", key: "tomato", name: "tomato", qty: 750, unit: "g", low: null, loc: "fridge", expires: ${day(0)}, updated: new Date().toISOString() },
  { id: "s4", key: "rice", name: "rice", qty: 200, unit: "g", low: { qty: 500, unit: "g" }, loc: "pantry", updated: new Date().toISOString() },
  { id: "s5", key: "onion", name: "onion", qty: 1, unit: "kg", low: null, loc: "pantry", updated: new Date().toISOString() },
  { id: "s6", key: "green peas", name: "green peas", qty: 500, unit: "g", low: null, loc: "freezer", expires: ${day(90)}, updated: new Date().toISOString() },
  { id: "s7", key: "milk", name: "milk", qty: 1, unit: "l", low: null, loc: "fridge", expires: ${day(3)}, updated: new Date().toISOString() } ] }))`;

(async () => {
  if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR); process.exit(2); }
  const site = staticServer(DIR, PREFIX);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/models/')) {
      const f = path.join(MODELS, path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
      return fs.createReadStream(f).pipe(res);
    }
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  fs.mkdirSync(OUT, { recursive: true });

  if (want('v34-home')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/');
    await p.shot('v34-home');
    p.close();
  }
  if (want('v34-picker')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/scan/');
    await p.tap('[data-scan-manual]'); await sleep(500);
    for (const k of ['tomato', 'onion', 'bhindi']) { await p.tap(`[data-picker-item="${k}"] .pk-pick`); await sleep(100); }
    await p.eval('[document.querySelector("[data-picker]"), ...document.querySelectorAll("[data-picker] *")].forEach(e => { if (e.scrollTop) e.scrollTop = 0; })');
    await p.shot('v34-picker');
    p.close();
  }
  if (want('v34-scan-review')) {
    const p = await page(BASE);
    const haveModel = fs.existsSync(path.join(MODELS, 'mirage.cact'));
    if (haveModel) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(BASE + '/models/')};` });
    await p.go2(PREFIX + '/scan/');
    let ready = false;
    if (haveModel) {
      await p.click('[data-ai-enable=mirage]');
      ready = await until(p, '!!window.Rasoi.ScanAI && /Ready/.test(document.querySelector("[data-ai=scan] [data-ai-status]").textContent)', 60000);
    }
    const doc = await p.send('DOM.getDocument', {});
    const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
    await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [PHOTO] });
    if (ready) {
      await until(p, '!!document.querySelector("[data-scan]").getAttribute("data-scan-last")', 60000);
      await p.eval('document.querySelector("[data-picker]") && document.querySelector("[data-picker]").open && document.querySelector("[data-picker]").close()');
      console.log('model found:', await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-last")'));
    } else {
      await until(p, '!!document.querySelector("[data-picker]") && document.querySelector("[data-picker]").open');
      for (const k of ['tomato', 'potato', 'carrot', 'brinjal']) { await p.tap(`[data-picker-item="${k}"] .pk-pick`); await sleep(100); }
      await p.tap('[data-picker-done]'); await sleep(300);
      console.log('(no model: manual-picker fallback)');
    }
    await p.eval('(document.querySelector("[data-scan-preview]") || document.body).scrollIntoView({ block: "start" }); scrollBy(0, -70)');
    await p.shot('v34-scan-review');
    p.close();
  }
  if (want('v34-profile')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/profile/');
    await p.eval('localStorage.setItem("rasoi.profile.v1", JSON.stringify({ name: "Asha", servings: 3, diet: "veg", avoid: ["mushroom"], region: "South", weight: 60 }))');
    await p.go2(PREFIX + '/profile/');
    await p.shot('v34-profile');
    p.close();
  }
  if (want('v34-kitchen-usesoon')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/inventory/');
    await p.eval(SEED);
    await p.go2(PREFIX + '/inventory/');
    await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
    await until(p, '/\\w/.test(document.querySelector("[data-ks-soonrec]").textContent)');
    await p.eval('document.querySelector("[data-ks-soon]").scrollIntoView({ block: "start" }); scrollBy(0, -72)');
    await p.shot('v34-kitchen-usesoon');
    p.close();
  }
  if (want('v34-undo-snackbar')) {
    const p = await page(BASE);
    await p.go2(PREFIX + '/inventory/');
    await p.eval(SEED);
    await p.go2(PREFIX + '/inventory/');
    await until(p, 'document.querySelector("[data-kitchen]").getAttribute("data-ready") === "1"');
    await p.eval('document.querySelector("[data-ks-list]").scrollIntoView({ block: "start" }); scrollBy(0, -72)');
    await p.eval('window.confirm = () => true');
    const r = await p.eval('(() => { const e = document.querySelector(".ks-item .icon-btn-danger"); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()');
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] });
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(p, '!!document.querySelector("[data-snack-action]")');
    await p.shot('v34-undo-snackbar');
    p.close();
  }
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
