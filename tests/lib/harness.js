// Shared by tests/regress.test.js: a GitHub-Pages-like static server and a fresh headless-Chromium page over CDP.
// (Node 22+, no npm packages.)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.onnx': 'application/octet-stream', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.wav': 'audio/wav' };

function staticServer(DIR, PREFIX) {
  return http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const p = decodeURIComponent(u.pathname);
    const notFound = () => { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); res.end(fs.readFileSync(path.join(DIR, '404.html'))); };
    if (!p.startsWith(PREFIX + '/') && p !== PREFIX) return notFound();
    const rel = p.slice(PREFIX.length) || '/';
    let file = path.join(DIR, rel);
    if (!file.startsWith(DIR)) return notFound();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!rel.endsWith('/')) { res.writeHead(301, { Location: p + '/' + u.search }); return res.end(); }
      file = path.join(file, 'index.html');
    }
    if (!fs.existsSync(file)) return notFound();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    res.end(fs.readFileSync(file));
  });
}

async function browserWs() {
  const ver = await (await fetch(CDP + '/json/version')).json();
  const bws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise(r => bws.addEventListener('open', r, { once: true }));
  let id = 0;
  const send = (method, params = {}) => new Promise(r => { const i = ++id; bws.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === i) { bws.removeEventListener('message', h); r(m.result); } }); bws.send(JSON.stringify({ id: i, method, params })); });
  return { ver, bws, send };
}

/** A page in its own throw-away browser context (empty storage, caches, service workers). */
async function openPage(BASE, opts = {}) {
  const b = await browserWs();
  const { browserContextId } = await b.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const ws = new WebSocket(b.ver.webSocketDebuggerUrl.replace(/browser\/.*$/, 'page/' + targetId));
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else events.push(m);
  });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  if (opts.dark) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const page = {
    events, send, browserContextId, browser: b,
    async go(p, w = 390, h = 900) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      await send('Page.navigate', { url: BASE + p });
      for (let i = 0; i < 80; i++) { await sleep(100); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(200);
      await page.eval('window.Rasoi && window.Rasoi.cardsReady ? window.Rasoi.cardsReady.then(() => 1, () => 1) : 1');   // catalogue cards fetched for a filtered URL
    },
    async reload() {
      await send('Page.reload', {});
      await sleep(300);
      for (let i = 0; i < 80; i++) { await sleep(100); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(200);
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || 'eval error: ' + expr.slice(0, 80));
      return r.result.result.value;
    },
    click: sel => page.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`),
    close: () => { ws.close(); b.bws.close(); },
  };
  return page;
}

/** Switch the service worker's target offline too (page network emulation does not reach it). */
async function swOffline(on, state) {
  if (!on) { if (state.ws) { state.ws.close(); state.ws = null; } return true; }
  const list = await (await fetch(CDP + '/json/list')).json();
  const sw = list.find(t => t.type === 'service_worker' && /\/sw\.js/.test(t.url));
  if (!sw) return false;
  const ws = new WebSocket(sw.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const send = (method, params = {}) => new Promise(r => { const i = ++id; ws.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === i) { ws.removeEventListener('message', h); r(m); } }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Network.enable');
  const r = await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  state.ws = ws;
  return !r.error;
}

/** WCAG contrast of two "rgb(r, g, b)" strings. */
function contrast(a, b) {
  const lum = s => { const [r, g, bl] = s.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

module.exports = { staticServer, openPage, swOffline, contrast, sleep, CDP };
