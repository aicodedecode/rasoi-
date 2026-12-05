// No AI vendor or model names in anything a visitor sees or hears (v3.4.1).
// The on-device AI is called "On-device AI", "Smart Scan", "Voice cook mode", "Phone voice (offline)" in the UI.
// Allowed: the vendored runtime folder (assets/vendor/…), code identifiers, file paths and comments, attribute values
// that are not shown or announced (data-*, src, href, CSP), and the required licence notices printed on /licenses/
// ([data-license-text]).
//   php tools/build_static.php && node tests/brand.test.js [static-dir] [/rasoi-] [--no-browser]
// Part 1 (no browser): every i18n string (both languages), every built HTML page's visible text and announced
// attributes, the inline i18n tables, the manifest, the model labels and the error-message mapping.
// Part 2 (headless Chromium on :9222): the rendered DOM text + aria/alt/title/placeholder in English and Hindi for
// home, /ai/ (with the JS-built model list), /scan/, /inventory/, /pantry/, cook mode, /credits/, /licenses/, and a
// forced model-download failure on /ai/ and /scan/.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const DIR = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(ROOT, 'static'));
const PREFIX = ((process.argv[3] && !process.argv[3].startsWith('--')) ? process.argv[3] : '/rasoi-').replace(/\/$/, '');
const NO_BROWSER = process.argv.includes('--no-browser');
// "whistle" is also a cooking word (pressure-cooker whistles in the recipes), so the model names Whistle and Needle are
// matched as capitalised proper nouns or next to "model"; the other names case-insensitively.
// v3.5 adds the Smart Scan engine's names: the runtime (ONNX Runtime), the model family and its makers, the exporter
// and the JS library family. "Apple" is a fruit in the catalogue, so only the company forms are matched.
const NAMES_CI = /cactus|mirage|hugging ?face|huggingface|\bhf\.co\b|liquid ?ai|\blfm\d?\b|\b(whistle|needle)\b[ -]*(speech |vision |stt )?(model|runtime|ai)\b|\bonnx|openai|open ai\b|xenova|transformers(\.js)?\b|mobileclip|\bvit-b|\bclip (model|vit)/i;
const NAMES_CS = /\bWhistle\b|\bNeedle\b|\bWHISTLE\b|\bCLIP\b|\bApple (Inc|ML|Machine|Research)\b|\bby Apple\b|\bMicrosoft\b/;
const NAMES = { test: s => NAMES_CI.test(String(s)) || NAMES_CS.test(String(s)), source: NAMES_CI.source + '|' + NAMES_CS.source };
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
const hits = (s) => [].concat(String(s).match(new RegExp('.{0,50}(' + NAMES_CI.source + ').{0,50}', 'gi')) || [], String(s).match(new RegExp('.{0,50}(' + NAMES_CS.source + ').{0,50}', 'g')) || []);

// ---------------------------------------------------------------- 1a: i18n dictionary (PHP source of every UI string)
const dict = JSON.parse(execFileSync('php', ['-r', 'require "includes/helpers.php"; require "includes/i18n.php"; echo json_encode(i18n_dict(), JSON_UNESCAPED_UNICODE);'], { cwd: ROOT }).toString());
const bad = Object.entries(dict).filter(([, v]) => v.some(s => NAMES.test(String(s))));
ok('i18n: no string (English or Hindi) names the AI vendor or models (' + Object.keys(dict).length + ' keys)', bad.length === 0, bad.map(([k]) => k));
for (const k of ['ai.model.scan.title', 'ai.model.scan.use', 'ai.model.old', 'ai.model.old.use', 'sc.unsure', 'sc.foundunsure', 'ai.model.whistle', 'footer.licenses', 'ai.err.network', 'ai.err.verify', 'ai.err.memory', 'ai.err.runtime', 'ai.err.generic', 'ai.err.storage', 'ai.err.input']) {
  ok('i18n: ' + k + ' exists in both languages', Array.isArray(dict[k]) && dict[k][0] && dict[k][1] && dict[k][0] !== dict[k][1]);
}
ok('i18n: settings names are "Scan model (~N MB)" / "Voice model (~N MB)"', dict['ai.model.scan.title'][0] === 'Scan model (~{1} MB)' && dict['ai.model.whistle'][0] === 'Voice model (~{1} MB)');
ok('i18n: footer link "Open-source licenses" / "खुला स्रोत लाइसेंस"', dict['footer.licenses'][0] === 'Open-source licenses' && dict['footer.licenses'][1] === 'खुला स्रोत लाइसेंस');

// ---------------------------------------------------------------- 1b: JS string tables and error mapping
const A = require(path.join(ROOT, 'assets/js/ai-core.js'));
ok('model labels are neutral', Object.values(A.MODELS).concat([A.SCAN]).every(m => !NAMES.test(m.label)), Object.values(A.MODELS).map(m => m.label));
ok('i18n: the old "Also seen" line is gone (raw labels such as "gingerbread man cookie" are never shown)', !dict['sc.also'] && !/data-scan-also/.test(fs.readFileSync(path.join(ROOT, 'scan.php'), 'utf8')));
const workerErrors = [
  'model: HTTP 404', 'runtime: HTTP 500', 'Failed to fetch', 'NetworkError when attempting to fetch resource.',
  'The downloaded mirage.cact did not match its checksum. Please try again.', 'cactus.wasm does not match Cactus 4.0.0', 'whistle.cact is not the expected model',
  'Not enough memory for the model on this device.', 'cactus.js did not load', 'Mirage is not loaded', 'Whistle is not loaded', 'unknown model mirage',
  'cactus_describe failed: something', 'cactus_transcribe failed', 'cactus_load failed', 'worker error', 'bad image size', 'audio must be 0-30 s',
  'The downloaded model did not match its checksum. Please try again.', 'The downloaded runtime did not match its checksum. Please try again.', 'runtime did not load', 'not loaded',
  'labels: HTTP 404', "failed to call OrtRun(). ERROR_CODE: 6", 'no available backend found. ERR: [webgpu] RuntimeError: Aborted()', 'WebAssembly.instantiate(): Out of memory',
  'QuotaExceededError', 'deleted', 'done', '', undefined];
const mapped = workerErrors.map(e => A.userError(e));
ok('userError(): every worker/runtime error maps to an ai.err.* key', mapped.every(k => /^ai\.err\.[a-z]+$/.test(k) && dict[k]), mapped);
ok('userError(): the mapped words never name the engine or a model', mapped.every(k => dict[k].every(s => !NAMES.test(s))));
ok('userError(): network, checksum, memory and runtime errors get their own advice',
  A.userError('model: HTTP 404') === 'ai.err.network' && A.userError(workerErrors[4]) === 'ai.err.verify' && A.userError(workerErrors[7]) === 'ai.err.memory'
  && A.userError('cactus.js did not load') === 'ai.err.runtime' && A.userError('QuotaExceededError') === 'ai.err.storage' && A.userError('bad image size') === 'ai.err.input');
for (const f of ['ai.js', 'scan.js', 'scan-worker.js']) {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8');
  ok(f + ': raw error text is never put on the page', !/fmt\(t\('(ai|sc)\.failed'\),\s*err(\s*&&\s*err)?\.message/.test(src));
  ok(f + ': model label/repo never rendered', !/textContent\s*=\s*m\.(label|repo)|m\.repo\s*\+/.test(src));
}

// ---------------------------------------------------------------- 1c: built HTML (every page), inline i18n tables, manifest
if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error('No build in ' + DIR + ' (run php tools/build_static.php)'); process.exit(2); }
function htmlFiles(d) {
  const out = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (!(e.name === 'vendor' && d.endsWith('assets'))) out.push(...htmlFiles(f)); }
    else if (e.name.endsWith('.html')) out.push(f);
  }
  return out;
}
const ent = s => s.replace(/&(amp|lt|gt|quot|#39|#039|apos|nbsp);/g, (m, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", apos: "'", nbsp: ' ' })[x]);
/** Text a visitor can see or a screen reader announces, from raw HTML. */
function visible(html) {
  const out = [];
  const i18n = html.match(/<script type="application\/json" id="i18n-data">([\s\S]*?)<\/script>/);
  if (i18n) { try { for (const v of Object.values(JSON.parse(i18n[1]))) out.push(...[].concat(v)); } catch (e) { out.push('BROKEN i18n JSON'); } }
  const title = html.match(/<title>([\s\S]*?)<\/title>/); if (title) out.push(ent(title[1]));
  for (const m of html.matchAll(/<meta\s+[^>]*(?:name|property)="(description|og:title|og:description|og:site_name|twitter:title|twitter:description|application-name|apple-mobile-web-app-title)"[^>]*content="([^"]*)"/g)) out.push(ent(m[2]));
  let body = html.replace(/<pre[^>]*data-license-text[^>]*>[\s\S]*?<\/pre>/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<head>[\s\S]*?<\/head>/, ' ');
  for (const m of body.matchAll(/\s(?:alt|title|aria-label|placeholder|aria-description|aria-roledescription|value)="([^"]*)"/g)) out.push(ent(m[1]));
  out.push(ent(body.replace(/<[^>]+>/g, ' ')));
  return out.join('\n');
}
const files = htmlFiles(DIR);
const badPages = [];
for (const f of files) { const h = hits(visible(fs.readFileSync(f, 'utf8'))); if (h.length) badPages.push([path.relative(DIR, f), h.slice(0, 3)]); }
ok('built pages: no vendor/model name in visible text, titles, meta descriptions, aria/alt/title/placeholder or inline i18n tables (' + files.length + ' pages)', badPages.length === 0, badPages.slice(0, 5));
const mustHave = ['index.html', 'ai/index.html', 'scan/index.html', 'inventory/index.html', 'pantry/index.html', 'credits/index.html', 'licenses/index.html', 'cook/aloo-gobi/index.html', 'recipe/aloo-gobi/index.html', '404.html', 'offline/index.html'];
ok('the checked pages include /ai/, /scan/, /inventory/, /pantry/, cook mode, /credits/, /licenses/', mustHave.every(f => files.includes(path.join(DIR, f))), mustHave.filter(f => !files.includes(path.join(DIR, f))));
const man = fs.readFileSync(path.join(DIR, 'manifest.webmanifest'), 'utf8');
ok('manifest: no vendor/model name', !NAMES.test(man), hits(man));
const credits = fs.readFileSync(path.join(DIR, 'credits/index.html'), 'utf8');
ok('/credits/: AI credit section removed, photo credits kept', !/id="cr-ai"/.test(credits) && /data-credit-list/.test(credits) && /creativecommons\.org/.test(credits));
const lic = fs.readFileSync(path.join(DIR, 'licenses/index.html'), 'utf8');
ok('/licenses/: prints the bundled NOTICE and the Apache-2.0 text', /Licensed under the Apache License, Version 2\.0/.test(lic) && /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/.test(lic) && (lic.match(/data-license-text/g) || []).length === 4);
ok('/licenses/: prints the scan runtime MIT licence and the scan model licence (source, revision, SHA-256) inside the licence blocks only',
  /MIT License\s+Copyright \(c\) Microsoft Corporation/.test(lic) && /Copyright \(c\) 2021 OpenAI/.test(lic) && lic.includes(A.SCAN.model.revision) && lic.includes(A.SCAN.model.sha256)
  && /ThirdPartyNotices\.txt/.test(lic) && !NAMES.test(visible(lic)), hits(visible(lic)));
ok('/licenses/ is noindex', /<meta name="robots" content="noindex/.test(lic));
const home = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
ok('footer links to /licenses/ on every page (home checked)', new RegExp('href="' + PREFIX + '/licenses/"').test(home));
for (const f of ['LICENSE', 'NOTICE']) ok('vendor ' + f + ' still shipped in the build', fs.existsSync(path.join(DIR, 'assets/vendor/cactus/4.0.0', f)) && fs.existsSync(path.join(ROOT, 'assets/vendor/cactus/4.0.0', f)));
for (const f of ['LICENSE', 'ThirdPartyNotices.txt']) ok('scan runtime ' + f + ' shipped in the build', fs.existsSync(path.join(DIR, 'assets/vendor/ort/1.22.0', f)) && fs.existsSync(path.join(ROOT, 'assets/vendor/ort/1.22.0', f)));
const docLic = fs.readFileSync(path.join(ROOT, 'docs/LICENSES.md'), 'utf8');
ok('docs/LICENSES.md records the scan runtime and model licences', /ONNX Runtime Web 1\.22\.0/.test(docLic) && /MIT/.test(docLic) && docLic.includes(A.SCAN.model.revision));

// ---------------------------------------------------------------- 2: rendered DOM in headless Chromium
async function browser() {
  const http = require('http');
  const { staticServer, openPage, sleep } = require('./lib/harness');
  const site = staticServer(DIR, PREFIX);
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/missing-models/')) { res.writeHead(404); return res.end(); }   // forces a download failure
    site.emit('request', req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ORIGIN = 'http://127.0.0.1:' + server.address().port, BASE = ORIGIN + PREFIX;
  const DOM = `(() => {
    const skip = new Set([...document.querySelectorAll('[data-license-text]')]);
    const parts = [document.title, document.body.innerText];
    for (const m of document.querySelectorAll('meta[name=description], meta[property^="og:"], meta[name^="twitter:"]')) parts.push(m.content || '');
    for (const el of document.querySelectorAll('[aria-label], [alt], [title], [placeholder], [aria-description]')) {
      if ([...skip].some(s => s.contains(el))) continue;
      for (const a of ['aria-label', 'alt', 'title', 'placeholder', 'aria-description']) if (el.hasAttribute(a)) parts.push(el.getAttribute(a));
    }
    let t = parts.join('\\n');
    for (const s of skip) t = t.split(s.innerText).join(' ');
    return t; })()`;
  const until = async (p, expr, ms = 8000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.eval(expr)) return true; } catch (e) { /* loading */ } await sleep(100); } return false; };
  const pages = ['/', '/ai/', '/scan/', '/inventory/', '/pantry/', '/cook/aloo-gobi/', '/recipe/aloo-gobi/', '/credits/', '/licenses/', '/profile/'];
  const p = await openPage(BASE);
  for (const lang of ['en', 'hi']) {
    for (const u of pages) {
      await p.go(u, 390, 844);
      if (lang === 'hi' && await p.eval('document.documentElement.dataset.lang') !== 'hi') { await p.click('[data-lang-toggle]'); await sleep(250); }
      if (u === '/ai/') await until(p, `document.querySelectorAll('[data-ai-model]:not([hidden]) strong').length === 2 && [...document.querySelectorAll('[data-ai-model]:not([hidden]) [data-ai-model-status]')].every(s => s.textContent)`);
      if (u === '/cook/aloo-gobi/') await until(p, `!document.querySelector('[data-ai=voice]').hidden`);
      const text = await p.eval(DOM);
      ok(`rendered ${u} (${lang}): no vendor/model name in text, title, meta or aria/alt/title`, !NAMES.test(text), hits(text).slice(0, 3));
    }
    ok(`(${lang}) language actually ${lang}`, await p.eval('document.documentElement.dataset.lang || "en"') === lang);
  }
  // /ai/ model list in Hindi still shows the neutral names (we are in Hindi now)
  await p.go('/ai/', 390, 844);
  await until(p, `document.querySelectorAll('[data-ai-model]:not([hidden]) strong').length === 2`);
  const VIS = `[...document.querySelectorAll('[data-ai-model]:not([hidden]) strong')].map(x => x.textContent)`;
  ok('/ai/ (hi): models listed as स्कैन मॉडल / आवाज़ मॉडल with sizes', await p.eval(`(() => { const s = ${VIS}; return /^स्कैन मॉडल \\(~86 MB\\)$/.test(s[0]) && /^आवाज़ मॉडल \\(~18 MB\\)$/.test(s[1]); })()`), await p.eval(VIS));
  await p.click('[data-lang-toggle]'); await sleep(250);
  ok('/ai/ (en): models listed as "Scan model (~86 MB)" and "Voice model (~18 MB)"', await p.eval(`(() => { const s = ${VIS}; return s[0] === 'Scan model (~86 MB)' && s[1] === 'Voice model (~18 MB)'; })()`), await p.eval(VIS));
  ok('/ai/ says "Scan model (~86 MB)" in the page text too', /Scan model \(~86 MB\)/.test(await p.eval('document.querySelector("main").innerText')));
  ok('/ai/: the old scan model row is hidden while it is not saved', await p.eval(`document.querySelector('[data-ai-model=mirage]').hidden`));
  ok('/ai/ links to Open-source licenses', await p.eval(`!!document.querySelector('main a[href$="/licenses/"]') && !!document.querySelector('.site-footer a[href$="/licenses/"]')`));
  p.close();

  // A failed model download: helpful words, no internal names (the worker's raw error names the file)
  const q = await openPage(BASE);
  await q.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__RASOI_AI_MODEL_BASE__ = ${JSON.stringify(ORIGIN + '/missing-models/')};` });
  await q.go('/ai/', 390, 844);
  await until(q, `document.querySelectorAll('[data-ai-download]').length === 3`);
  await q.click('[data-ai-download=scan]');
  const failedAi = await until(q, `/Couldn't start/.test(document.querySelector('[data-ai-model=scan] [data-ai-model-status]').textContent)`, 60000);
  const st = await q.eval(`document.querySelector('[data-ai-model=scan] [data-ai-model-status]').textContent`);
  ok('/ai/ download failure: says to check the connection, names nothing internal', failedAi && /internet connection/.test(st) && !NAMES.test(st) && !/\.cact|\.onnx|HTTP/.test(st), st);
  await q.go('/scan/', 390, 844);
  await until(q, `!document.querySelector('[data-ai=scan]').hidden`);
  await q.click('[data-ai=scan] [data-ai-enable=scan]');
  const failedScan = await until(q, `/Couldn't start/.test(document.querySelector('[data-ai=scan] [data-ai-status]').textContent)`, 60000);
  const st2 = await q.eval(`document.querySelector('[data-ai=scan] [data-ai-status]').textContent`);
  ok('/scan/ enable failure: helpful, names nothing internal', failedScan && /internet connection/.test(st2) && !NAMES.test(st2) && !/\.cact|\.onnx|HTTP/.test(st2), st2);
  const all = await q.eval(DOM);
  ok('/scan/ after the failure: whole page still clean', !NAMES.test(all), hits(all).slice(0, 3));
  q.close();
  server.close();
}

(async () => {
  if (!NO_BROWSER) {
    try { await browser(); } catch (e) { failed++; console.error('FAIL: browser part', e && e.stack || e); }
  }
  console.log(`brand: ${passed} passed, ${failed} failed${NO_BROWSER ? ' (browser part skipped)' : ''}`);
  process.exit(failed ? 1 : 0);
})();
