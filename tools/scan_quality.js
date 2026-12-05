// Scan quality: runs the real on-device scan model (the pinned weights in tests/.models/, fetched by
// tests/ai.browser.test.js) on the freely licensed photos in tests/fixtures/scan/ through the /scan/ page, and scores
// what it ticked against a hand-made list of what is visibly in each photo (tests/fixtures/scan/truth.json).
//   php tools/build_static.php && node tools/scan_quality.js [static-dir] [--local] [--out file.json] [--only name]
//   (needs headless Chromium on :9222)
// Precision and recall are over the items the page PRE-TICKS (what lands in the kitchen if the cook just taps Add).
// "ok" look-alikes in truth.json are not counted as wrong ticks; they never count towards recall. The "Not sure"
// chips are scored separately as "suggest recall" (truth items that are either ticked or offered as a chip).
// --local also runs tests/fixtures/local/ (never committed; the user's own photo) and checks its "never" list.
// --dump <dir> also saves each photo's crop vectors (for tools/scan_calibrate.js, which tunes RasoiAI.SCAN_CAL offline).
// The numbers are reported in docs/SCAN.md. Confirmation stays mandatory whatever the score.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const args = process.argv.slice(2);
const flag = n => args.includes(n), opt = n => { const i = args.indexOf(n); return i === -1 ? null : args[i + 1]; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i && ['--out', '--only', '--dump'].includes(args[i - 1])));
const DIR = path.resolve(positional[0] || path.join(__dirname, '..', 'static'));
const MODELS = path.join(__dirname, '..', 'tests', '.models');
const FIX = path.join(__dirname, '..', 'tests', 'fixtures');
const T = JSON.parse(fs.readFileSync(path.join(FIX, 'scan', 'truth.json'), 'utf8'));
const LOCAL = flag('--local');
let PHOTOS = Object.assign({}, T.photos, LOCAL ? T.local : {});
if (opt('--only')) PHOTOS = Object.fromEntries(Object.entries(PHOTOS).filter(([f]) => opt('--only').split(',').some(o => f.includes(o))));
const OUT = opt('--out') || path.join(FIX, 'scan', 'quality.json');
const DUMP = opt('--dump');
if (DUMP) fs.mkdirSync(DUMP, { recursive: true });

(async () => {
  const site = staticServer(DIR, '/rasoi-');
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/models/')) {
      const f = path.join(MODELS, path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size, 'Access-Control-Allow-Origin': '*' });
      return fs.createReadStream(f).pipe(res);
    }
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(ORIGIN);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/models/')};${DUMP ? ' window.__RASOI_SCAN_DEBUG__ = true;' : ''}` });
  await p.go('/rasoi-/scan/', 390, 844);
  await p.click('[data-ai=scan] [data-ai-enable]');
  for (let i = 0; i < 960 && !(await p.eval('!!window.Rasoi.ScanAI && /Ready/.test(document.querySelector("[data-ai=scan] [data-ai-status]").textContent)')); i++) await sleep(250);
  const engine = await p.eval('window.Rasoi.ScanAI && window.Rasoi.ScanAI.engine ? window.Rasoi.ScanAI.engine() : "mirage"');
  const rows = [];
  for (const [file, spec] of Object.entries(PHOTOS)) {
    const truth = spec.truth, ok = spec.ok || [];
    await p.eval('document.querySelector("[data-scan]").removeAttribute("data-scan-last"); (window.Rasoi.ScanPage.rows()).length = 0; var d = document.querySelector("[data-picker]"); if (d && d.open) d.close()');
    const doc = await p.send('DOM.getDocument', {});
    const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
    const t0 = Date.now();
    await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [path.join(FIX, file)] });
    let last = null;
    for (let i = 0; i < 480 && !(last = await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-last")')); i++) await sleep(250);
    const res = last ? JSON.parse(last) : { found: [], unknown: [], ms: null };
    if (DUMP) fs.writeFileSync(path.join(DUMP, file.replace(/\//g, '__') + '.json'), JSON.stringify(Object.assign({ file, size: await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-size")') }, await p.eval('window.__RASOI_SCAN_LAST__'))));
    const ticked = res.ticked || res.found || [], suggest = res.suggest || [];
    const good = ticked.filter(k => truth.includes(k) || ok.includes(k)), hit = ticked.filter(k => truth.includes(k));
    const offered = truth.filter(k => ticked.includes(k) || suggest.includes(k));
    const row = { file, truth, ok, ticked, suggest, top: res.top || null, unknown: res.unknown || [], ms: res.ms, wall: Date.now() - t0,
      precision: ticked.length ? good.length / ticked.length : (truth.length ? 0 : 1), recall: hit.length / truth.length, suggestRecall: offered.length / truth.length };
    if (spec.never) row.neverHit = (ticked.concat(suggest)).filter(k => spec.never.includes(k));
    rows.push(row);
    await p.eval('var d = document.querySelector("[data-picker]"); if (d && d.open) d.close()');
  }
  const pub = rows.filter(r => !r.file.startsWith('local/'));
  const mean = k => pub.reduce((a, r) => a + r[k], 0) / Math.max(1, pub.length);
  // Micro-averaged too (every ticked item and every truth item counts once), less sensitive to one-item photos.
  const tick = pub.reduce((a, r) => a + r.ticked.length, 0), good = pub.reduce((a, r) => a + r.ticked.filter(k => r.truth.includes(k) || r.ok.includes(k)).length, 0);
  const tru = pub.reduce((a, r) => a + r.truth.length, 0), hit = pub.reduce((a, r) => a + r.ticked.filter(k => r.truth.includes(k)).length, 0);
  const sum = { precision: mean('precision'), recall: mean('recall'), suggestRecall: mean('suggestRecall'), microPrecision: tick ? good / tick : 0, microRecall: tru ? hit / tru : 0,
    msMean: Math.round(mean('ms')), msMax: Math.max(...pub.map(r => r.ms || 0)), photos: pub.length };
  rows.forEach(r => console.log(`${r.file}: ticked [${r.ticked.join(', ')}] chips [${r.suggest.join(', ')}] truth [${r.truth.join(', ')}] P ${(r.precision * 100).toFixed(0)}% R ${(r.recall * 100).toFixed(0)}% ${r.ms} ms${r.neverHit ? ' never-hit [' + r.neverHit.join(', ') + ']' : ''}`));
  console.log(`engine ${engine}: ${sum.photos} photos, mean precision ${(sum.precision * 100).toFixed(0)}%, mean recall ${(sum.recall * 100).toFixed(0)}%, ticked-or-chip recall ${(sum.suggestRecall * 100).toFixed(0)}%, micro P ${(sum.microPrecision * 100).toFixed(0)}% R ${(sum.microRecall * 100).toFixed(0)}%, model ${sum.msMean} ms mean, ${sum.msMax} ms max`);
  const ua = await p.eval('navigator.userAgent');
  fs.writeFileSync(OUT, JSON.stringify({ measured: new Date().toISOString().slice(0, 10), engine, browser: ua.replace(/HeadlessChrome/, 'Headless Chromium'), cpu: 'desktop CPU (2 cores, no GPU)', mean: sum,
    rows: rows.filter(r => !r.file.startsWith('local/')) }, null, 1) + '\n');
  if (LOCAL) { const l = rows.filter(r => r.file.startsWith('local/')); fs.writeFileSync(path.join(FIX, 'local', 'quality.local.json'), JSON.stringify(l, null, 1) + '\n'); }
  p.close(); server.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
