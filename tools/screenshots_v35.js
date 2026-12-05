// v3.5 Smart Scan screenshot at 390x844 (2x): docs/screenshots/v350-scan.png, the /scan/ review after the real scan
// model (tests/.models/vision_model_q4.onnx, fetched by tests/ai.browser.test.js) looked at a potato + red onion photo
// (tests/fixtures/scan/potatoes-onions-vendor.jpg, CC BY-SA 4.0, see tests/fixtures/scan/credits.json).
//   php tools/build_static.php && chromium --headless --remote-debugging-port=9222 about:blank &
//   node tools/screenshots_v35.js [static-dir] [/rasoi-] [photo]
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const A = require('../assets/js/ai-core.js');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const PHOTO = path.resolve(process.argv[4] || path.join(__dirname, '..', 'tests', 'fixtures', 'scan', 'potatoes-onions-vendor.jpg'));
const OUT = path.join(__dirname, '..', 'docs', 'screenshots'), MODELS = path.join(__dirname, '..', 'tests', '.models');
const until = async (p, expr, ms = 5000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };
(async () => {
  if (!fs.existsSync(path.join(MODELS, A.SCAN.model.name))) { console.error('No tests/.models/' + A.SCAN.model.name + ': run tests/ai.browser.test.js first'); process.exit(2); }
  const site = staticServer(DIR, PREFIX);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/models/')) {
      const f = path.join(MODELS, path.basename(u.pathname));
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
      return fs.createReadStream(f).pipe(res);
    }
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(ORIGIN);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/models/')};` });
  const go = async u => { await p.go(u, 390, 844); await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300); };
  await go(PREFIX + '/scan/');
  await p.click('[data-ai=scan] [data-ai-enable=scan]');
  if (!await until(p, '/Ready/.test(document.querySelector("[data-ai=scan] [data-ai-status]").textContent)', 110000)) throw new Error('model did not load');
  const doc = await p.send('DOM.getDocument', {});
  const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
  await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [PHOTO] });
  await until(p, '!!document.querySelector("[data-scan]").getAttribute("data-scan-last")', 90000);
  console.log('scan:', await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-last")'));
  await p.eval('document.querySelector("[data-scan-review]").scrollIntoView({ block: "start" }); scrollBy(0, -70)');
  await sleep(400);
  const r = await p.send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'v350-scan.png'), Buffer.from(r.result.data, 'base64'));
  const over = await p.eval('document.documentElement.scrollWidth - innerWidth');
  console.log('wrote docs/screenshots/v350-scan.png' + (over > 0 ? `  (horizontal overflow ${over}px!)` : ''));
  p.close(); server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
