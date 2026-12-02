/* Rasoi on-device AI worker: runs the Cactus 4.0.0 WebAssembly runtime off the main thread.
   One worker per model (Mirage for photos, Whistle for speech). Nothing leaves the device: the only network
   requests are the runtime files (this site) and the model weights (Hugging Face, pinned revision), both
   only after the person taps "Enable". The weights are checked against their SHA-256 and kept in Cache
   Storage ("cactus-models-4.0.0"), so later visits load them from the device.
   The build runs without SharedArrayBuffer or threads, so it needs no COOP/COEP headers (GitHub Pages has none).

   Messages in:  {id, type: 'load', model, core, runtimeJs, runtimeWasm, modelUrl?}
                 {id, type: 'describe', rgb: ArrayBuffer, w, h, options, keywords}      (Mirage)
                 {id, type: 'transcribe', pcm: ArrayBuffer (Float32, 16 kHz mono), language, keywords}  (Whistle)
   Messages out: {type: 'progress', phase, loaded, total}, {id, type: 'ok', …}, {id, type: 'error', message} */
'use strict';
var A = null, M = null, kind = 0, outPtr = 0, OUT = 0, modelInfo = null;

function post(m, transfer) { self.postMessage(m, transfer || []); }
function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function sha256(bytes) { return crypto.subtle.digest('SHA-256', bytes).then(hex); }

/** GET with byte progress. */
function fetchBytes(url, phase, expected) {
  return fetch(url, { credentials: 'omit' }).then(function (res) {
    if (!res.ok) throw new Error(phase + ': HTTP ' + res.status);
    var total = Number(res.headers.get('content-length')) || expected || 0;
    if (!res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    var reader = res.body.getReader(), chunks = [], got = 0, last = 0;
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(got), at = 0;
          chunks.forEach(function (c) { out.set(c, at); at += c.length; });
          post({ type: 'progress', phase: phase, loaded: got, total: total || got });
          return out;
        }
        chunks.push(r.value); got += r.value.length;
        var now = Date.now();
        if (now - last > 120) { last = now; post({ type: 'progress', phase: phase, loaded: got, total: total }); }
        return pump();
      });
    }
    return pump();
  });
}

/** The weights: from Cache Storage when we have them, else downloaded, verified and cached. */
function weights(m, url) {
  var store = (typeof caches !== 'undefined') ? caches.open(A.CACHE).catch(function () { return null; }) : Promise.resolve(null);
  return store.then(function (cache) {
    return (cache ? cache.match(url) : Promise.resolve(null)).then(function (hit) {
      if (hit) {
        post({ type: 'progress', phase: 'model', loaded: m.size, total: m.size, cached: true });
        return hit.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), cached: true }; });
      }
      return fetchBytes(url, 'model', m.size).then(function (bytes) {
        post({ type: 'progress', phase: 'verify', loaded: bytes.length, total: bytes.length });
        return sha256(bytes).then(function (h) {
          if (h !== m.sha256) throw new Error('The downloaded ' + m.file + ' did not match its checksum. Please try again.');
          if (!cache) return { bytes: bytes, cached: false };
          var res = new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length), 'X-Sha256': h } });
          return cache.put(url, res).catch(function () { /* quota: keep it in memory for this visit */ }).then(function () { return { bytes: bytes, cached: false }; });
        });
      });
    });
  });
}

function cstr(s) {
  var b = new TextEncoder().encode(String(s)), p = M._malloc(b.length + 1);
  M.HEAPU8.set(b, p); M.HEAPU8[p + b.length] = 0;
  return p;
}
function lastError(op) {
  var p = M._cactus_last_error();
  return new Error(op + ' failed' + (p ? ': ' + M.UTF8ToString(p) : ''));
}
function readOut() { return JSON.parse(M.UTF8ToString(outPtr)); }

function load(msg) {
  var t0 = Date.now();
  importScripts(msg.core);
  A = self.RasoiAI;
  modelInfo = A.MODELS[msg.model];
  if (!modelInfo) throw new Error('unknown model ' + msg.model);
  importScripts(msg.runtimeJs);
  if (typeof self.createCactus !== 'function') throw new Error('cactus.js did not load');
  return fetchBytes(msg.runtimeWasm, 'runtime', A.RUNTIME.wasmSize).then(function (wasm) {
    return sha256(wasm).then(function (h) {
      if (h !== A.RUNTIME.wasmSha256) throw new Error('cactus.wasm does not match Cactus ' + A.RUNTIME.version);
      return Promise.all([self.createCactus({ wasmBinary: wasm, print: function () {}, printErr: function () {} }), weights(modelInfo, msg.modelUrl || modelInfo.url)]);
    });
  }).then(function (r) {
    M = r[0];
    var w = r[1].bytes, p = M._malloc(w.length);
    if (!p) throw new Error('Not enough memory for the model on this device.');
    M.HEAPU8.set(w, p);
    // The archive stays in WASM memory for the worker's life: the engine may read tensors in place.
    if (M._cactus_load(p, BigInt(w.length)) < 0) throw lastError('cactus_load');
    kind = M._cactus_models();
    if (!(kind & modelInfo.kind)) throw new Error(modelInfo.file + ' is not the expected model');
    OUT = modelInfo.kind === 4 ? 16 << 20 : 1 << 20;
    outPtr = M._malloc(OUT);
    return { models: kind, ms: Date.now() - t0, cached: r[1].cached, runtime: A.RUNTIME.version, sharedMemory: typeof SharedArrayBuffer !== 'undefined' && self.crossOriginIsolated === true };
  });
}

function describe(msg) {
  if (!(kind & 4)) throw new Error('Mirage is not loaded');
  var rgb = new Uint8Array(msg.rgb);
  if (rgb.length !== msg.w * msg.h * 3) throw new Error('bad image size');
  var p = M._malloc(rgb.length), o = cstr(JSON.stringify(msg.options || {})), lang = cstr('en'),
      kw = msg.keywords && msg.keywords.length ? cstr(msg.keywords.join('\n')) : 0, t0 = Date.now();
  try {
    M.HEAPU8.set(rgb, p);
    M.HEAPU8[outPtr] = 0;
    if (M._cactus_describe(p, msg.w, msg.h, o, lang, kw, outPtr, OUT) < 0) throw lastError('cactus_describe');
    return { result: readOut(), ms: Date.now() - t0 };
  } finally { M._free(p); M._free(o); M._free(lang); if (kw) M._free(kw); }
}

function transcribe(msg) {
  if (!(kind & 2)) throw new Error('Whistle is not loaded');
  var pcm = new Float32Array(msg.pcm);
  if (!pcm.length || pcm.length > 16000 * 30) throw new Error('audio must be 0-30 s');
  var p = M._malloc(pcm.byteLength), lang = cstr(msg.language || 'en'),
      kw = msg.keywords && msg.keywords.length ? cstr(msg.keywords.join('\n')) : 0, t0 = Date.now();
  try {
    M.HEAPU8.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), p);
    M.HEAPU8[outPtr] = 0;
    if (M._cactus_transcribe(p, pcm.length, lang, kw, 0, outPtr, OUT) < 0) throw lastError('cactus_transcribe');
    return { result: readOut(), ms: Date.now() - t0 };
  } finally { M._free(p); M._free(lang); if (kw) M._free(kw); }
}

self.onmessage = function (ev) {
  var msg = ev.data || {};
  Promise.resolve().then(function () {
    if (msg.type === 'load') return load(msg);
    if (msg.type === 'describe') return describe(msg);
    if (msg.type === 'transcribe') return transcribe(msg);
    throw new Error('unknown message ' + msg.type);
  }).then(function (r) {
    r.id = msg.id; r.type = 'ok';
    post(r);
  }, function (e) {
    post({ id: msg.id, type: 'error', message: (e && e.message) || String(e) });
  });
};
