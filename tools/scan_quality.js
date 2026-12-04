// Scan quality: runs the real on-device Mirage model (Cactus 4.0.0, tests/.models/mirage.cact, fetched by
// tests/ai.browser.test.js) on the freely licensed photos in tests/fixtures/scan/ through the /scan/ page, and scores
// what it found against a hand-made list of what is visibly in each photo (precision / recall per photo).
//   php tools/build_static.php && node tools/scan_quality.js [static-dir]   (needs headless Chromium on :9222)
// The numbers are reported in docs/SCAN.md. Confirmation stays mandatory whatever the score.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const MODELS = path.join(__dirname, '..', 'tests', '.models');
const FIX = path.join(__dirname, '..', 'tests', 'fixtures');
// What a person sees in each photo, as kitchen keys (items not in the produce catalogue are left out).
const TRUTH = {
  'scan/okra-potato-onion-tomato.jpg': ['bhindi', 'potato', 'onion', 'tomato', 'raw banana'],
  'scan/colours-of-india-veg.jpg': ['green chilli', 'tomato', 'onion', 'potato'],
  'scan/sabzi-mandi.jpg': ['tomato', 'carrot', 'capsicum', 'brinjal', 'cucumber', 'coriander leaves', 'potato'],
  'scan/limes-gourds-brinjal.jpg': ['lemon', 'brinjal'],
  'veg-bin.jpg': ['brinjal', 'cucumber', 'tomato', 'carrot']
};
(async () => {
  if (!fs.existsSync(path.join(MODELS, 'mirage.cact'))) { console.error('No tests/.models/mirage.cact: run tests/ai.browser.test.js first'); process.exit(2); }
  const site = staticServer(DIR, '/rasoi-');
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
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(ORIGIN);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/models/')};` });
  await p.go('/rasoi-/scan/', 390, 844);
  await p.click('[data-ai-enable=mirage]');
  for (let i = 0; i < 480 && !(await p.eval('!!window.Rasoi.ScanAI && /Ready/.test(document.querySelector("[data-ai=scan] [data-ai-status]").textContent)')); i++) await sleep(250);
  const rows = [];
  for (const [file, truth] of Object.entries(TRUTH)) {
    await p.eval('document.querySelector("[data-scan]").removeAttribute("data-scan-last"); (window.Rasoi.ScanPage.rows()).length = 0; document.querySelector("[data-picker]") && document.querySelector("[data-picker]").close()');
    const doc = await p.send('DOM.getDocument', {});
    const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
    const t0 = Date.now();
    await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [path.join(FIX, file)] });
    let last = null;
    for (let i = 0; i < 400 && !(last = await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-last")')); i++) await sleep(250);
    const res = last ? JSON.parse(last) : { found: [], unknown: [], ms: null };
    const hit = res.found.filter(k => truth.includes(k));
    rows.push({ file, truth, found: res.found, unknown: res.unknown, ms: res.ms, wall: Date.now() - t0,
                precision: res.found.length ? hit.length / res.found.length : 0, recall: hit.length / truth.length });
    await p.eval('document.querySelector("[data-picker]") && document.querySelector("[data-picker]").open && document.querySelector("[data-picker]").close()');
  }
  const P = rows.reduce((a, r) => a + r.precision, 0) / rows.length, Rc = rows.reduce((a, r) => a + r.recall, 0) / rows.length;
  rows.forEach(r => console.log(`${r.file}: found [${r.found.join(', ')}] truth [${r.truth.join(', ')}] also [${(r.unknown || []).join(', ')}] precision ${(r.precision * 100).toFixed(0)}% recall ${(r.recall * 100).toFixed(0)}% model ${r.ms} ms`));
  console.log(`mean precision ${(P * 100).toFixed(0)}%, mean recall ${(Rc * 100).toFixed(0)}%`);
  fs.writeFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'scan', 'quality.json'), JSON.stringify({ measured: new Date().toISOString().slice(0, 10), runtime: 'Cactus 4.0.0 + Mirage (headless Chromium, desktop CPU)', rows, mean: { precision: P, recall: Rc } }, null, 1) + '\n');
  p.close(); server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
