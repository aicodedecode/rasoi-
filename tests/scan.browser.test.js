// v3.5 Smart Scan end to end on the /scan/ page, with the real scan model in headless Chromium (390x844, touch).
//   php tools/build_static.php && node tests/scan.browser.test.js [static] [/rasoi-]
// The weights are the pinned file in tests/.models/ (fetched by tests/ai.browser.test.js); the page is pointed at the
// local copy with window.__RASOI_AI_MODEL_BASE__. Checks the user's bug report (potatoes + red onions on a wire rack
// came back as "Coconut 60% sure, 7 pcs ≈2.8 kg" plus "gingerbread man cookie, cooling rack"):
//   - a potato + red onion photo ticks potato and onion, never coconut, and shows no non-food words;
//   - nothing below the calibrated confidence is pre-ticked; unsure items are "Not sure — is it one of these?" chips;
//   - scanned amounts start at 1 in a unit the cook picks (no invented counts or kg);
//   - confirm-before-add and the manual picker still work; the page is cross-origin isolated once the service worker
//     controls it, so the model runs on several threads.
// If tests/fixtures/local/user-potato-onion.jpg exists (the user's own photo, never committed) it is checked too.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const A = require('../assets/js/ai-core.js');
const MODELS = path.join(__dirname, '.models'), FIX = path.join(__dirname, 'fixtures');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const until = async (p, expr, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await p.eval(expr)) return true; } catch (e) { /* navigating */ } await sleep(200); } return false; };

(async () => {
  const f = path.join(MODELS, A.SCAN.model.name);
  if (!fs.existsSync(f) || crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') !== A.SCAN.model.sha256) {
    console.log('scan-browser: SKIPPED (no ' + A.SCAN.model.name + ' in tests/.models/: run tests/ai.browser.test.js first)'); process.exit(0);
  }
  const site = staticServer(DIR, PREFIX);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/models/')) {
      const m = path.join(MODELS, path.basename(u.pathname));
      if (!fs.existsSync(m)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(m).size });
      return fs.createReadStream(m).pipe(res);
    }
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(ORIGIN + PREFIX);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/models/')};` });
  await p.go('/scan/', 390, 844);
  ok('Smart Scan is off until turned on; the button says ~86 MB; nothing downloaded yet', await p.eval(`/~86 MB/.test(document.querySelector('[data-ai-enable=scan]').textContent)
    && !performance.getEntriesByType('resource').some(e => /scan-worker|vendor\\/ort|\\.onnx|scan-labels/.test(e.name))`));
  await p.click('[data-ai=scan] [data-ai-enable=scan]');
  ok('the scan model downloads, is checked and is ready', await until(p, `/Ready/.test(document.querySelector('[data-ai=scan] [data-ai-status]').textContent)`, 110000),
    await p.eval(`document.querySelector('[data-ai=scan] [data-ai-status]').textContent`));
  // Reload once the service worker controls the page: /scan/ is then cross-origin isolated (threads).
  await until(p, 'navigator.serviceWorker.controller !== null', 8000);
  await p.go('/scan/', 390, 844);
  ok('/scan/ is cross-origin isolated under the service worker (COOP + COEP), so the model can use threads', await p.eval('self.crossOriginIsolated === true'));
  ok('after a reload the saved model is used without asking again', await until(p, `/saved|Ready/i.test(document.querySelector('[data-ai=scan] [data-ai-status]').textContent)`, 10000));

  async function scan(file) {
    await p.eval('document.querySelector("[data-scan]").removeAttribute("data-scan-last"); Rasoi.ScanPage.rows().length = 0; var d = document.querySelector("[data-picker]"); if (d && d.open) d.close()');
    const doc = await p.send('DOM.getDocument', {});
    const q = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-scan-photo=gallery]' });
    await p.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [file] });
    await until(p, 'document.querySelector("[data-scan]").getAttribute("data-scan-last")', 90000);
    return JSON.parse(await p.eval('document.querySelector("[data-scan]").getAttribute("data-scan-last") || "{}"'));
  }
  const text = () => p.eval('document.querySelector("[data-scan-review]").innerText');

  // ---------------------------------------------------------------- the user's case: potatoes + red onions
  const r1 = await scan(path.join(FIX, 'scan/potatoes-onions-vendor.jpg'));
  console.log('  potatoes-onions-vendor:', JSON.stringify(r1));
  ok('potato + red onion photo: potato and onion are pre-ticked', r1.ticked && r1.ticked.includes('potato') && r1.ticked.includes('onion'), r1);
  ok('…coconut is never ticked', !r1.ticked.includes('coconut'), r1);
  ok('…the tiles show both, ticked, with "% sure"', await p.eval(`['potato', 'onion'].every(k => { const li = document.querySelector('[data-scan-item="' + k + '"]'); return li && !li.classList.contains('is-off') && /\\d+% sure/.test(li.textContent); })`));
  ok('…every pre-ticked item cleared the calibrated bar', await p.eval(`[...document.querySelectorAll('[data-scan-conf=scan]')].every(c => parseInt(c.textContent, 10) >= ${Math.round(A.SCAN_CAL.tick * 100)})`));
  const t1 = await text();
  ok('…no raw non-food labels and no "Also seen" line', !/also seen|gingerbread|cooling rack|wire rack|cookie/i.test(t1), t1);
  ok('…amounts start at 1 with a unit the cook picks (no invented counts or kg)', await p.eval(`['potato', 'onion'].every(k => { const li = document.querySelector('[data-scan-item="' + k + '"]');
    const sel = li.querySelector('[data-scan-unit]'); return li.querySelector('[data-scan-amt]').textContent === '1' && sel && sel.value === 'kg' && [...sel.options].map(o => o.value).includes('pcs'); })`));
  await p.eval(`(() => { const s = document.querySelector('[data-scan-item="potato"] [data-scan-unit]'); s.value = 'pcs'; s.dispatchEvent(new Event('change')); })()`);
  ok('…picking "pcs" keeps 1 and shows the weight hint for one potato', await p.eval(`(() => { const li = document.querySelector('[data-scan-item="potato"]'); return li.querySelector('[data-scan-amt]').textContent === '1' && li.querySelector('[data-scan-unit]').value === 'pcs' && /≈/.test(li.querySelector('.scan-g').textContent); })()`));
  if (r1.suggest.length) {
    ok('"Not sure — is it one of these?" shows at most 3 chips, none of them already ticked', await p.eval(`(() => { const c = document.querySelector('[data-scan-chips]'); const chips = [...c.querySelectorAll('[data-scan-chip]')];
      return !c.hidden && /Not sure — is it one of these\\?/.test(c.textContent) && chips.length >= 1 && chips.length <= 3 && chips.every(b => !document.querySelector('[data-scan-item="' + b.dataset.scanChip + '"]')); })()`));
    const chip = r1.suggest[0];
    await p.eval(`document.querySelector('[data-scan-chip="${chip}"]').click()`);
    ok('tapping a chip adds it as a tile ("You picked it") and removes the chip', await p.eval(`!!document.querySelector('[data-scan-item="${chip}"]') && /You picked it/.test(document.querySelector('[data-scan-item="${chip}"]').textContent) && !document.querySelector('[data-scan-chip="${chip}"]')`));
    await p.eval(`document.querySelector('[data-scan-item="${chip}"] [data-scan-toggle]').click()`);
  }
  ok('nothing is in the kitchen before confirming', await p.eval(`!(JSON.parse(localStorage.getItem('rasoi.kitchen.v1') || '{"items":[]}').items || []).some(i => i.key === 'potato')`));
  ok('the Add button counts only the ticked tiles', await p.eval(`(() => { const n = document.querySelectorAll('[data-scan-item]:not(.is-off)').length; return new RegExp('Add ' + n + ' to Kitchen').test(document.querySelector('[data-scan-add]').textContent); })()`));
  ok('the manual picker is still one tap away (Add more)', await p.eval(`!!document.querySelector('[data-scan-more]') && !document.querySelector('[data-scan-more]').disabled`));

  // ---------------------------------------------------------------- a single-item photo and a photo with nothing sure
  const r2 = await scan(path.join(FIX, 'scan/eggs-tray.jpg'));
  ok('a tray of eggs: Eggs ticked, quickly (the coarse views agree, so the fine crops are skipped)', r2.ticked && r2.ticked[0] === 'egg', r2);
  console.log('  eggs-tray:', JSON.stringify(r2));
  const r3 = await scan(path.join(FIX, 'scan/paneer-cubes.jpg'));
  ok('paneer cubes: Paneer ticked', r3.ticked && r3.ticked.includes('paneer'), r3);
  // Hindi: the chips heading and the tile names in Devanagari, still no engine names
  await p.click('[data-lang-toggle]'); await sleep(300);
  const r4 = await scan(path.join(FIX, 'scan/potatoes-onions-vendor.jpg'));
  ok('Hindi: आलू and प्याज़ tiles, chips heading in Hindi', r4.ticked.includes('potato') && await p.eval(`/आलू/.test(document.querySelector('[data-scan-grid]').textContent) && (document.querySelector('[data-scan-chips]').hidden || /पक्का नहीं/.test(document.querySelector('[data-scan-chips]').textContent))`));
  await p.click('[data-lang-toggle]'); await sleep(300);

  // ---------------------------------------------------------------- the user's own photo (local only)
  const local = path.join(FIX, 'local', 'user-potato-onion.jpg');
  if (fs.existsSync(local)) {
    const r5 = await scan(local);
    console.log('  local user photo:', JSON.stringify(r5));
    ok('LOCAL user photo (potatoes + red onions on a wire rack): potato and onion ticked, coconut never ticked or offered', r5.ticked.includes('potato') && r5.ticked.includes('onion') && !r5.ticked.includes('coconut') && !r5.suggest.includes('coconut'), r5);
    ok('LOCAL user photo: no "gingerbread man cookie / cooling rack" text', !/gingerbread|cooling rack|cookie/i.test(await text()));
  } else console.log('  (no local user photo: skipped that check)');

  // ---------------------------------------------------------------- confirm adds only ticked items
  await scan(path.join(FIX, 'scan/potatoes-onions-vendor.jpg'));
  await p.eval(`document.querySelector('[data-scan-item="onion"] [data-scan-toggle]').click()`);   // skip onion
  await p.eval(`document.querySelector('[data-scan-add]').click()`);
  await sleep(600);
  const kitchen = await p.eval(`JSON.stringify((JSON.parse(localStorage.getItem('rasoi.kitchen.v1') || '{}').items || []).map(i => [i.key, i.qty, i.unit]))`);
  ok('Add to Kitchen saves only what stayed ticked, at the amount shown (1 kg potato), not onion', /\["potato",1,"kg"\]/.test(kitchen) && !/"onion"/.test(kitchen), kitchen);

  p.close(); server.close();
  console.log(`scan-browser: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
