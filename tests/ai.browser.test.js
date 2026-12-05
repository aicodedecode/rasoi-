// Browser tests for the photos and the opt-in on-device AI, in headless Chromium over CDP. Serves the static build
// under /rasoi-/ like GitHub Pages.
//   php tools/build_static.php && node tests/ai.browser.test.js [static] [/rasoi-]
//
// End to end: the real workers load the real runtimes (v3.5 Smart Scan: the vendored image runtime + the scan model;
// voice: cactus.wasm + Whistle), check their SHA-256, cache them, scan a real photo on "What can I cook?" and
// transcribe real speech. tests/scan.browser.test.js covers the /scan/ page itself. The weights come from Hugging Face
// (pinned revisions) through curl into tests/.models/, and the page is pointed at a local copy with
// window.__RASOI_AI_MODEL_BASE__, because this browser may not reach the internet. If the weights can't be
// fetched, the end-to-end part is SKIPPED and says so; everything else still runs.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const A = require('../assets/js/ai-core.js');
const N = require('../tools/recipes.json').recipes.length, NPHOTO = Object.keys(require('../tools/photos.json').photos).length;
const MODELS_DIR = path.join(__dirname, '.models');
let passed = 0, failed = 0, skipped = [];
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };

function haveModel(id) {
  const m = id === 'scan' ? { file: A.SCAN.model.name, url: A.SCAN.model.url, sha256: A.SCAN.model.sha256 } : A.MODELS[id], f = path.join(MODELS_DIR, m.file);
  if (fs.existsSync(f) && crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') === m.sha256) return true;
  try {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
    execFileSync('curl', ['-sSfL', '--max-time', '300', '-o', f + '.part', m.url], { stdio: 'pipe' });
    if (crypto.createHash('sha256').update(fs.readFileSync(f + '.part')).digest('hex') !== m.sha256) throw new Error('checksum');
    fs.renameSync(f + '.part', f);
    return true;
  } catch (e) { console.error('(could not fetch ' + m.file + ': ' + e.message.split('\n')[0] + ')'); return false; }
}

async function waitFor(p, expr, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await p.eval(expr)) return true; await sleep(250); }
  return false;
}

(async () => {
  const site = staticServer(DIR, PREFIX);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname.startsWith('/models/')) {   // test-only copy of the Hugging Face weights
      const f = path.join(MODELS_DIR, path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
      return fs.createReadStream(f).pipe(res);
    }
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port, BASE = ORIGIN + PREFIX;

  // ---------------------------------------------------------------- photos
  let p = await openPage(BASE);
  await p.go('/recipe/pav-bhaji/', 1280, 900);
  ok('recipe hero is a real photo, eager + fetchpriority=high, sized', await p.eval(`(() => { const i = document.querySelector('.recipe-art .dish-photo');
    return !!i && i.getAttribute('fetchpriority') === 'high' && i.loading !== 'lazy' && i.getAttribute('width') === '800' && i.getAttribute('height') === '600' && /pav-bhaji-800\\.webp/.test(i.src) && i.srcset.includes('400w') && i.complete && i.naturalWidth > 0; })()`));
  ok('credit line under the photo: author, licence link, Commons source', await p.eval(`(() => { const c = document.querySelector('.recipe-art figcaption.photo-credit');
    return !!c && !!c.querySelector('a[rel~=license][href*="creativecommons.org"]') && !!c.querySelector('a[href^="https://commons.wikimedia.org/wiki/File:"]') && /Nundhaa/.test(c.textContent); })()`));
  ok('og:image and JSON-LD image are the dish photo', await p.eval(`(() => { const og = document.querySelector('meta[property="og:image"]').content;
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
    return /\\/assets\\/photos\\/pav-bhaji-og\\.jpg/.test(og) && ld.image[0] === og && /pav-bhaji-800\\.webp/.test(ld.image[1]); })()`));
  ok('similar-recipe cards: lazy photos with srcset', await p.eval(`[...document.querySelectorAll('.rcard .dish-photo')].length >= 1 && [...document.querySelectorAll('.rcard .dish-photo')].every(i => i.loading === 'lazy' && i.srcset.includes('800w') && i.getAttribute('alt') === '')`));
  await p.go('/recipe/pav-bhaji/', 390, 900);   // phone, like the Lighthouse runs (the 1280px layout has an older 0.13 shift from the intro column, same as before the photos)
  ok('no layout shift from the photos on a phone (CLS ~0)', await p.eval(`new Promise(r => { let s = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) s += e.value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => r(s < 0.05), 800); })`));
  ok('the recipe page loads no AI code', await p.eval(`!performance.getEntriesByType('resource').some(e => /ai(-core|-worker)?\\.js|cactus/.test(e.name))`));
  await p.go('/recipe/kosha-mangsho/', 1280, 900);
  ok('a recipe without a free photo keeps its SVG plate and no credit line', await p.eval(`!!document.querySelector('.recipe-art svg.dish-art') && !document.querySelector('.photo-credit') && /og-card\\.png/.test(document.querySelector('meta[property="og:image"]').content)`));
  await p.go('/', 390, 900);
  await p.eval('window.Rasoi.showAllCards && window.Rasoi.showAllCards()');
  ok('catalogue cards use photos, lazily', await p.eval(`(() => { const im = [...document.querySelectorAll('[data-grid] .rcard-art img')]; const ph = im.filter(i => i.classList.contains('dish-photo'));
    return im.length === ${N} && ph.length === ${NPHOTO} && ph.every(i => i.loading === 'lazy' && i.getAttribute('width') === '400' && i.getAttribute('height') === '300'); })()`));
  ok('home page loads no AI code', await p.eval(`!performance.getEntriesByType('resource').some(e => /ai(-core|-worker)?\\.js|cactus/.test(e.name))`));
  ok('footer links to credits and on-device AI', await p.eval(`!!document.querySelector('.site-footer a[href$="/credits/"]') && !!document.querySelector('.site-footer a[href$="/ai/"]')`));
  await p.go('/credits/', 1280, 900);
  const nPhotos = Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools/photos.json'))).photos).length;
  ok('/credits lists every photo with author, licence and source', await p.eval(`(() => { const items = [...document.querySelectorAll('[data-credit]')];
    return items.length === ${nPhotos} && items.every(li => li.querySelector('.credit-line a[href^="https://commons.wikimedia.org/wiki/File:"]') && li.querySelector('.pc-author').textContent.trim().length > 1); })()`));
  ok('/credits names the fallbacks and links to the open-source licenses (no AI credit section)', await p.eval(`document.querySelectorAll('.fallback-list li').length === ${Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools/photos.json'))).fallback).length} && !document.getElementById('cr-ai') && !!document.querySelector('main a[href$="/licenses/"]')`));
  await p.go('/licenses/', 1280, 900);
  ok('/licenses prints the runtime NOTICE and the Apache License 2.0 text (+ the scan runtime and model licences)', await p.eval(`document.querySelectorAll('[data-license-text]').length === 4 && /Licensed under the Apache License, Version 2\\.0/.test(document.querySelectorAll('[data-license-text]')[0].textContent) && /TERMS AND CONDITIONS/.test(document.querySelectorAll('[data-license-text]')[1].textContent)`));
  const notice = await (await fetch(BASE + '/assets/vendor/cactus/4.0.0/NOTICE')).text();
  ok('NOTICE + LICENSE served', /Apache License, Version 2\.0/.test(notice) && (await fetch(BASE + '/assets/vendor/cactus/4.0.0/LICENSE')).ok);

  // photos are cached on view by the service worker, not precached
  await p.go('/recipe/idli/', 390, 900);
  await waitFor(p, `navigator.serviceWorker.controller !== null`, 8000) || await p.reload();
  await p.go('/recipe/idli/', 390, 900);
  await sleep(500);
  ok('service worker caches viewed photos in rasoi-photos only', await p.eval(`(async () => { const names = await caches.keys(); if (!names.includes('rasoi-photos')) return false;
    const keys = (await (await caches.open('rasoi-photos')).keys()).map(r => r.url); const shell = [];
    for (const n of names.filter(n => /-shell$/.test(n))) shell.push(...(await (await caches.open(n)).keys()).map(r => r.url));
    return keys.some(u => /idli-(400|800)\\.webp/.test(u)) && !shell.some(u => /\\/assets\\/photos\\//.test(u)); })()`));
  p.close();

  // ---------------------------------------------------------------- AI panels: shown only when supported, nothing loaded before the tap
  p = await openPage(BASE);
  await p.go('/pantry/', 390, 900);
  ok('pantry: AI panel visible with the size on the button', await p.eval(`(() => { const r = document.querySelector('[data-ai=fridge]'); const b = r && r.querySelector('[data-ai-enable=scan]');
    return !!r && !r.hidden && !!b && !b.hidden && /~86 MB/.test(b.textContent); })()`));
  ok('pantry: no worker, runtime, vocabulary or model fetched before the tap', await p.eval(`!performance.getEntriesByType('resource').some(e => /ai-worker|scan-worker|cactus\\.(js|wasm)|\\.cact|vendor\\/ort|\\.onnx|scan-labels/.test(e.name))`));
  await p.go('/cook/idli/', 390, 900);
  ok('cook: voice bar with read-aloud and an enable button (~18 MB)', await p.eval(`(() => { const r = document.querySelector('[data-ai=voice]');
    return !!r && !r.hidden && /~18 MB/.test(r.querySelector('[data-ai-enable=whistle]').textContent) && !!r.querySelector('[data-voice-read]'); })()`));
  ok('cook: says voice commands are English only', await p.eval(`/English only/.test(document.querySelector('[data-ai=voice]').textContent)`));
  // The command handling without any model: a transcript straight in (what the worker would return).
  await p.eval(`document.querySelector('[data-ai=voice]').dispatchEvent(new CustomEvent('rasoi:transcript', { detail: 'Next.' }))`);
  ok('voice: "next" moves to step 1', await p.eval(`Rasoi.Cook.index() === 1`));
  await p.eval(`document.querySelector('[data-ai=voice]').dispatchEvent(new CustomEvent('rasoi:transcript', { detail: 'agla' }))`);
  ok('voice: Hindi "agla" moves on too', await p.eval(`Rasoi.Cook.index() === 2`));
  await p.eval(`document.querySelector('[data-ai=voice]').dispatchEvent(new CustomEvent('rasoi:transcript', { detail: 'Go back.' }))`);
  ok('voice: "go back"', await p.eval(`Rasoi.Cook.index() === 1`));
  await p.eval(`document.querySelector('[data-ai=voice]').dispatchEvent(new CustomEvent('rasoi:transcript', { detail: 'the next day we went shopping for onions and rice' }))`);
  ok('voice: chatter does nothing', await p.eval(`Rasoi.Cook.index() === 1 && /not a command/.test(document.querySelector('[data-voice-heard]').textContent)`));
  p.close();

  p = await openPage(BASE);
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.WebAssembly;' });
  await p.go('/pantry/', 390, 900);
  ok('no WebAssembly: the pantry AI panel stays hidden, the pantry still works', await p.eval(`document.querySelector('[data-ai=fridge]').hidden && document.querySelectorAll('[data-pick]').length > 10`));
  await p.go('/ai/', 390, 900);
  ok('no WebAssembly: the settings page says why', await p.eval(`!document.querySelector('[data-ai=settings]').hidden && !document.querySelector('[data-ai-unsupported]').hidden`));
  p.close();

  // ---------------------------------------------------------------- end to end with the real runtime and models
  const e2e = haveModel('scan') && haveModel('whistle');
  if (!e2e) skipped.push('end-to-end Smart Scan/Whistle run (weights could not be fetched)');
  if (e2e) {
    p = await openPage(BASE);
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/models/')};` });
    await p.go('/pantry/', 390, 900);
    await waitFor(p, `!!(Rasoi.Pantry && Rasoi.Pantry.data())`, 8000);
    await p.click('[data-ai-enable=scan]');
    ok('progress bar shows while downloading', await waitFor(p, `!document.querySelector('[data-ai=fridge] [data-ai-progress]').hidden || /Ready/.test(document.querySelector('[data-ai=fridge] [data-ai-status]').textContent)`, 10000));
    const ready = await waitFor(p, `/Ready/.test(document.querySelector('[data-ai=fridge] [data-ai-status]').textContent)`, 120000);
    ok('the scan model loads in its worker (runtime + model, checksums ok)', ready, await p.eval(`document.querySelector('[data-ai=fridge] [data-ai-status]').textContent`));
    ok('the scan worker runs the pinned runtime 1.22.0 with all 130 vocabulary classes', await p.eval(`(() => { const i = RasoiAIPage.engine('scan').info; return !!i && i.runtime === '1.22.0' && i.classes === 130 && /^(wasm|webgpu)$/.test(i.ep); })()`), await p.eval(`JSON.stringify(RasoiAIPage.engine('scan').info)`));
    ok('model and runtime binary kept in Cache Storage (scan-models-v1), not in the app caches', await p.eval(`(async () => { const k = (await (await caches.open('scan-models-v1')).keys()).map(r => r.url);
      const app = []; for (const n of (await caches.keys()).filter(n => /^rasoi-/.test(n))) app.push(...(await (await caches.open(n)).keys()).map(r => r.url));
      return k.some(u => /vision_model_q4\\.onnx$/.test(u)) && k.some(u => /jsep\\.wasm$/.test(u)) && !app.some(u => /\\.onnx|jsep\\.wasm/.test(u)); })()`));
    ok('the pantry page is not cross-origin isolated (only /scan/ is)', await p.eval(`!self.crossOriginIsolated`));
    // A real photo through the file input.
    const doc = await p.send('DOM.getDocument', {});
    const node = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '[data-ai-photo]' });
    await p.send('DOM.setFileInputFiles', { nodeId: node.result.nodeId, files: [path.join(__dirname, 'fixtures/veg-bin.jpg')] });
    const got = await waitFor(p, `!document.querySelector('[data-ai-confirm]').hidden || /Couldn't/.test(document.querySelector('[data-ai=fridge] [data-ai-status]').textContent)`, 120000);
    const found = await p.eval(`[...document.querySelectorAll('[data-ai-found] input')].map(c => c.value)`);
    ok('the scan on a real fridge-bin photo finds tomato and brinjal (ticks to confirm)', got && found.includes('tomato') && found.includes('brinjal'), found);
    ok('…and offers nothing that is not food', await p.eval(`!document.querySelector('[data-ai-also]').textContent`));
    ok('the photo was never uploaded (no request with image data)', await p.eval(`!performance.getEntriesByType('resource').some(e => /upload|describe/.test(e.name))`));
    await p.eval(`document.querySelectorAll('[data-ai-found] input').forEach(c => { c.checked = c.value === 'tomato'; })`);
    await p.eval(`document.querySelector('[data-ai-confirm]').requestSubmit()`);
    await sleep(300);
    ok('confirming adds only the ticked ingredients to the pantry', await p.eval(`Rasoi.Pantry.have().includes('tomato') && JSON.parse(localStorage.getItem('rasoi.pantry.v1')).have.includes('tomato') && document.querySelector('[data-pantry-results]').children.length > 0`));
    console.log('  scan:', await p.eval(`document.querySelector('[data-ai=fridge]').getAttribute('data-ai-last')`));

    // Voice: real speech through Whistle in the worker.
    await p.go('/cook/kanda-poha/', 390, 900);
    await p.click('[data-ai-enable=whistle]');
    const vready = await waitFor(p, `!document.querySelector('[data-voice-ptt]').hidden`, 120000);
    ok('Whistle loads; push-to-talk and hands-free buttons appear', vready, await p.eval(`document.querySelector('[data-ai=voice] [data-ai-status]').textContent`));
    const wav = f => { const b = fs.readFileSync(path.join(__dirname, 'fixtures', f)); let o = 12; while (o < b.length) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'data') { const s = []; for (let i = 0; i < n; i += 2) s.push(b.readInt16LE(o + 8 + i) / 32768); return s; } o += 8 + n + (n % 2); } };
    await p.eval(`document.querySelector('[data-ai=voice]').__transcribe(new Float32Array(${JSON.stringify(wav('voice-next.wav'))}))`);
    ok('Whistle hears "next" -> step 1', await waitFor(p, `Rasoi.Cook.index() === 1`, 20000), await p.eval(`document.querySelector('[data-ai=voice]').getAttribute('data-voice-last')`));
    const hasTimer = await p.eval(`!!document.querySelector('[data-screen="1"] [data-timer]')`);
    await p.eval(`document.querySelector('[data-ai=voice]').__transcribe(new Float32Array(${JSON.stringify(wav('voice-start-timer.wav'))}))`);
    await sleep(1500);
    const last = await p.eval(`document.querySelector('[data-ai=voice]').getAttribute('data-voice-last')`);
    ok('Whistle hears "start timer"', /start-timer/.test(last), last);
    if (hasTimer) ok('…and the step timer runs', await p.eval(`!!document.querySelector('[data-screen="1"] [data-timer].is-running')`));
    console.log('  whistle:', last);

    // Settings: both saved; the pre-v3.5 scan model (still saved on phones that used it) can be deleted; delete works.
    await p.eval(`caches.open('cactus-models-4.0.0').then(c => c.put(${JSON.stringify(ORIGIN + '/models/')} + 'mirage.cact', new Response(new Uint8Array(8))))`);
    await p.go('/ai/', 390, 900);
    ok('settings: scan and voice models saved on this device', await waitFor(p, `['scan', 'whistle'].every(id => document.querySelector('[data-ai-model=' + id + ']').dataset.saved === '1')`, 5000));
    ok('settings: the old scan model shows as "Old scan model (no longer used)" with Delete, and no Download',
      await waitFor(p, `(() => { const li = document.querySelector('[data-ai-model=mirage]'); return !li.hidden && /Old scan model/.test(li.textContent) && !li.querySelector('[data-ai-delete]').hidden && li.querySelector('[data-ai-download]').hidden; })()`, 5000));
    await p.click('[data-ai-delete=mirage]');
    ok('settings: deleting the old scan model frees it and keeps the voice model', await waitFor(p, `document.querySelector('[data-ai-model=mirage]').hidden`, 5000)
      && await p.eval(`caches.open('cactus-models-4.0.0').then(c => c.keys()).then(k => !k.some(r => /mirage/.test(r.url)) && k.some(r => /whistle/.test(r.url)))`));
    await p.click('[data-ai-delete=scan]');
    ok('settings: deleting the scan model removes it and its runtime binary', await waitFor(p, `document.querySelector('[data-ai-model=scan]').dataset.saved === '0'`, 5000)
      && await p.eval(`caches.open('scan-models-v1').then(c => c.keys()).then(k => k.length === 0)`));
    // Cancel: start the download again and cancel it at once.
    await p.go('/pantry/', 390, 900);
    await p.click('[data-ai-enable=scan]');
    await p.click('[data-ai-cancel]');
    await sleep(500);
    ok('cancel stops the download and nothing half-done is cached', await p.eval(`/cancelled/i.test(document.querySelector('[data-ai=fridge] [data-ai-status]').textContent) && !document.querySelector('[data-ai-enable=scan]').hidden`)
      && await p.eval(`caches.open('scan-models-v1').then(c => c.keys()).then(k => !k.some(r => /\\.onnx/.test(r.url)))`));
    p.close();
  }

  server.close();
  console.log(`ai-browser: ${passed} passed, ${failed} failed` + (skipped.length ? `, SKIPPED: ${skipped.join('; ')}` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
