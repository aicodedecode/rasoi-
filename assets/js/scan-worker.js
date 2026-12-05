/* Rasoi Smart Scan worker (v3.5): runs the image half of the scan model off the main thread and scores each crop
   against the kitchen vocabulary (assets/data/scan-labels.json). Nothing leaves the device: the only network requests
   are the runtime files (this site) and the model weights (pinned revision), both only after the cook turns Smart
   Scan on. The runtime binary and the weights are checked against their SHA-256 and kept in Cache Storage
   ("scan-models-v1"), so later visits and offline use load them from the device. No threads, so no COOP/COEP needed.

   Messages in:  {id, type: 'load', core, runtimeJs, runtimeDir, wasmUrl, modelUrl, labelsUrl}
                 {id, type: 'scan', views: [{kind, rgba: ArrayBuffer (size*size*4)}], size, debug}
   Messages out: {type: 'progress', phase, loaded, total, cached}, {id, type: 'ok', …}, {id, type: 'error', message} */
'use strict';
var A = null, S = null, session = null, L = null, ep = 'wasm', modelBytes = null, inName = 'pixel_values', outName = 'image_embeds';

function post(m, transfer) { self.postMessage(m, transfer || []); }
function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function sha256(bytes) { return crypto.subtle.digest('SHA-256', bytes).then(hex); }

function fetchBytes(url, phase, expected) {
  return fetch(url, { credentials: 'omit' }).then(function (res) {
    if (!res.ok) throw new Error(phase + ': HTTP ' + res.status);
    var total = expected || Number(res.headers.get('content-length')) || 0;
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
/** A pinned file: from Cache Storage when we have it, else downloaded, checked against its SHA-256 and cached. */
function pinned(url, phase, size, sha) {
  var store = (typeof caches !== 'undefined') ? caches.open(S.cache).catch(function () { return null; }) : Promise.resolve(null);
  return store.then(function (cache) {
    return (cache ? cache.match(url) : Promise.resolve(null)).then(function (hit) {
      if (hit) {
        post({ type: 'progress', phase: phase, loaded: size, total: size, cached: true });
        return hit.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), cached: true }; });
      }
      return fetchBytes(url, phase, size).then(function (bytes) {
        post({ type: 'progress', phase: 'verify', loaded: bytes.length, total: bytes.length });
        return sha256(bytes).then(function (h) {
          if (h !== sha) throw new Error('The downloaded ' + phase + ' did not match its checksum. Please try again.');
          if (!cache) return { bytes: bytes, cached: false };
          var res = new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length), 'X-Sha256': h } });
          return cache.put(url, res).catch(function () { /* quota: keep it in memory for this visit */ }).then(function () { return { bytes: bytes, cached: false }; });
        });
      });
    });
  });
}

function makeSession(model) {
  var gpu = typeof navigator !== 'undefined' && navigator.gpu && typeof navigator.gpu.requestAdapter === 'function';
  var opts = function (eps) { return { executionProviders: eps, graphOptimizationLevel: 'all' }; };
  var wasm = function () { ep = 'wasm'; return ort.InferenceSession.create(model, opts(['wasm'])); };
  if (!gpu) return wasm();
  return navigator.gpu.requestAdapter().then(function (ad) {
    if (!ad) return wasm();
    ep = 'webgpu';
    return ort.InferenceSession.create(model, opts(['webgpu', 'wasm'])).catch(wasm);
  }, wasm);
}

function load(msg) {
  var t0 = Date.now();
  importScripts(msg.core);
  A = self.RasoiAI; S = A.SCAN;
  importScripts(msg.runtimeJs);
  if (typeof self.ort !== 'object' || !ort.InferenceSession) throw new Error('runtime did not load');
  return pinned(msg.wasmUrl, 'runtime', S.runtime.wasmSize, S.runtime.wasmSha256).then(function (w) {
    ort.env.wasm.wasmBinary = w.bytes;
    ort.env.wasm.wasmPaths = msg.runtimeDir;            // the small loader (.mjs) next to the binary
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
    return Promise.all([pinned(msg.modelUrl, 'model', S.model.size, S.model.sha256),
      fetch(msg.labelsUrl, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('labels: HTTP ' + r.status); return r.json(); })]);
  }).then(function (r) {
    L = A.scanLabels(r[1]);
    post({ type: 'progress', phase: 'start', loaded: 1, total: 1 });
    modelBytes = r[0].bytes;
    return makeSession(modelBytes).then(function (s) {
      session = s;
      if (ep === 'wasm') modelBytes = null;   // only kept for the GPU -> CPU fallback below
      inName = s.inputNames[0]; outName = s.outputNames.indexOf('image_embeds') !== -1 ? 'image_embeds' : s.outputNames[0];
      return { ms: Date.now() - t0, cached: r[0].cached, runtime: S.runtime.version, ep: ep, classes: L.n, sharedMemory: self.crossOriginIsolated === true };
    });
  });
}

function embed(views, size) {
  var n = views.length, per = 3 * size * size, data = new Float32Array(n * per), feeds = {};
  views.forEach(function (v, i) { A.scanPixels(new Uint8ClampedArray(v.rgba), size, data, i * per); });
  feeds[inName] = new ort.Tensor('float32', data, [n, 3, size, size]);
  var run = function () { return session.run(feeds).then(function (out) { var e = out[outName]; modelBytes = null; return { d: e.dims[1], data: e.data }; }); };
  // A phone GPU that accepted the model but fails to run it: fall back to the CPU once, for good.
  return run().catch(function (err) {
    if (ep !== 'webgpu' || !modelBytes) throw err;
    ep = 'wasm';
    return ort.InferenceSession.create(modelBytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }).then(function (s) { session = s; return run(); });
  });
}
/** The whole photo and the 2x2 crops first; the 3x3 crops only when those disagree (RasoiAI.scanCoarseEnough). */
function scan(msg) {
  if (!session) throw new Error('not loaded');
  var size = msg.size || S.size, cal = msg.cal || A.SCAN_CAL;
  if (!msg.views.length || msg.views.some(function (v) { return !v.rgba || v.rgba.byteLength !== size * size * 4; })) throw new Error('bad image size');
  var coarse = msg.views.filter(function (v) { return v.kind !== 'g3'; }), fine = msg.views.filter(function (v) { return v.kind === 'g3'; });
  var t0 = Date.now(), views = [], embeds = [];
  function add(list, r) {
    for (var i = 0; i < list.length; i++) {
      var e = r.data.subarray(i * r.d, (i + 1) * r.d);
      views.push({ kind: list[i].kind, probs: A.scanProbs(e, L, cal.logitScale) });
      if (msg.debug) embeds.push.apply(embeds, Array.prototype.slice.call(e));
    }
  }
  return embed(coarse, size).then(function (r) {
    add(coarse, r);
    if (!fine.length || A.scanCoarseEnough(views, L, cal.agree)) return null;
    return embed(fine, size).then(function (r2) { add(fine, r2); });
  }).then(function () {
    var res = A.scanDecide(views, L, cal);
    res.ms = Date.now() - t0; res.ep = ep; res.views = views.length;
    if (msg.debug) { res.embeds = embeds; res.kinds = views.map(function (v) { return v.kind; }); }
    return res;
  });
}

self.onmessage = function (ev) {
  var msg = ev.data || {};
  Promise.resolve().then(function () {
    if (msg.type === 'load') return load(msg);
    if (msg.type === 'scan') return scan(msg);
    throw new Error('unknown message ' + msg.type);
  }).then(function (r) {
    r.id = msg.id; r.type = 'ok';
    post(r);
  }, function (e) {
    post({ id: msg.id, type: 'error', message: (e && e.message) || String(e) });
  });
};
