/* Rasoi on-device AI (opt-in): Smart Scan (fridge / sabzi photo -> kitchen keys; v3.5: image-text matching on the
   vendored image runtime in assets/js/scan-worker.js, see RasoiAI.SCAN) and voice cook mode (Whistle, on the
   Cactus 4.0.0 WebAssembly runtime in assets/js/ai-worker.js). Each model runs in its own Web Worker. Nothing is uploaded. The models are only
   downloaded after the cook taps "Enable on-device AI", are kept in Cache Storage, and can be deleted on the
   On-device AI page. The panels stay hidden in browsers that can't run it.
   All model output goes into the page with textContent. */
(function () {
  'use strict';
  var A = window.RasoiAI, R = window.Rasoi || {};
  var roots = Array.prototype.slice.call(document.querySelectorAll('[data-ai]'));
  if (!A || !roots.length) return;
  var t = R.t || function (k) { return k; }, fmt = R.fmt || function (s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, n) { return a[n]; }); };
  var cfg = roots[0].dataset;
  var TEST_BASE = typeof window.__RASOI_AI_MODEL_BASE__ === 'string' ? window.__RASOI_AI_MODEL_BASE__ : null;   // tests serve the weights locally

  function supported() {
    try {
      return typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function'
        && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))
        && typeof Worker === 'function' && typeof BigInt === 'function' && typeof TextEncoder === 'function'
        && 'caches' in window && window.isSecureContext !== false && !!(window.crypto && crypto.subtle);
    } catch (e) { return false; }
  }
  if (!supported()) {
    roots.forEach(function (r) { var u = r.querySelector('[data-ai-unsupported]'); if (u) { r.hidden = false; u.hidden = false; r.querySelectorAll('[data-ai-needs]').forEach(function (n) { n.hidden = true; }); } });
    return;
  }

  function setText(el, s) { if (!el) return; el.textContent = s; if (R.lang && R.lang() === 'hi') el.lang = 'hi'; else el.removeAttribute('lang'); }
  /** An error for the page: plain words from the ai.err.* strings, never the raw text (it can name internal files). */
  function errText(err) { return t(A.userError ? A.userError(err && err.message || err) : 'ai.err.generic'); }
  function abs(u) { return new URL(u, location.href).href; }
  /** What the page needs to know about a model, whichever engine runs it. 'mirage' is the pre-v3.5 scan model:
      kept only so the settings page can offer to delete it. */
  function spec(id) {
    if (id === 'scan') {
      var S = A.SCAN;
      return { id: id, cache: S.cache, url: TEST_BASE ? TEST_BASE + S.model.name : S.model.url, bytes: S.bytes, size: S.model.size, revision: S.model.revision,
               titleKey: S.titleKey, useKey: S.useKey };
    }
    var m = A.MODELS[id];
    // The old scan model shares the voice model's runtime, so deleting it frees only its own file.
    return { id: id, cache: A.CACHE, url: TEST_BASE ? TEST_BASE + m.file : m.url, bytes: m.size + (id === 'mirage' ? 0 : A.RUNTIME.wasmSize), size: m.size, revision: m.revision,
             titleKey: id === 'mirage' ? 'ai.model.old' : 'ai.model.' + id, useKey: id === 'mirage' ? 'ai.model.old.use' : 'ai.model.' + id + '.use' };
  }
  function modelName(id) { return fmt(t(spec(id).titleKey), sizeMB(id)); }
  function modelUrl(id) { return spec(id).url; }
  function sizeMB(id) { return A.mb(spec(id).bytes); }

  // ---------------------------------------------------------------- engines (one worker per model)
  var engines = {};
  function drop(id, why) {
    var e = engines[id];
    if (!e) return;
    delete engines[id];
    try { e.worker.terminate(); } catch (x) {}
    Object.keys(e.pending).forEach(function (k) { e.pending[k].reject(new Error(why || 'cancelled')); });
  }
  function engine(id, onProgress) {
    var e = engines[id];
    if (e) { if (onProgress) e.listeners.push(onProgress); return e; }
    e = engines[id] = { id: id, pending: {}, seq: 0, listeners: onProgress ? [onProgress] : [] };
    e.worker = new Worker(id === 'scan' ? cfg.aiScanWorker : cfg.aiWorker);
    e.worker.onmessage = function (ev) {
      var d = ev.data || {};
      if (d.type === 'progress') { e.listeners.forEach(function (f) { try { f(d); } catch (x) {} }); return; }
      var p = e.pending[d.id];
      if (!p) return;
      delete e.pending[d.id];
      if (d.type === 'error') p.reject(new Error(d.message)); else p.resolve(d);
    };
    e.worker.onerror = function (ev) { ev.preventDefault(); drop(id, (ev && ev.message) || 'worker error'); };
    e.call = function (type, payload, transfer) {
      return new Promise(function (resolve, reject) {
        var i = ++e.seq; e.pending[i] = { resolve: resolve, reject: reject };
        var msg = payload || {}; msg.id = i; msg.type = type;
        e.worker.postMessage(msg, transfer || []);
      });
    };
    e.ready = id === 'scan'
      ? e.call('load', { core: abs(cfg.aiCore), runtimeJs: abs(cfg.aiScanJs), runtimeDir: abs(cfg.aiScanDir), wasmUrl: abs(cfg.aiScanWasm), modelUrl: modelUrl(id), labelsUrl: abs(cfg.aiScanLabels) })
      : e.call('load', { model: id, core: cfg.aiCore, runtimeJs: cfg.aiJs, runtimeWasm: cfg.aiWasm, modelUrl: modelUrl(id) });
    e.ready.then(function (r) { e.info = r; remember(id, true); }, function () { drop(id); });
    return e;
  }
  function isSaved(id) {
    return caches.open(spec(id).cache).then(function (c) { return c.match(modelUrl(id)); }).then(function (r) { return !!r; }).catch(function () { return false; });
  }
  /** Deleting the scan model also drops its runtime binary (same cache); the voice model keeps the shared Cactus runtime. */
  function removeModel(id) {
    drop(id, 'deleted'); remember(id, false);
    var sp = spec(id);
    return caches.open(sp.cache).then(function (c) {
      if (id !== 'scan') return c.delete(sp.url);
      return c.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return c.delete(k); })); });
    }).catch(function () { return false; });
  }
  var KEY = 'rasoi.ai.v1';
  function prefs() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function remember(id, on) { var p = prefs(); p[id] = !!on; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }

  /** Progress text for the worker's phases. */
  function progressText(d) {
    if (d.phase === 'runtime') return t('ai.runtime');
    if (d.phase === 'verify') return t('ai.verifying');
    if ((d.phase === 'model' || d.phase === 'runtime') && d.cached) return t('ai.starting');
    if (d.phase === 'start') return t('ai.starting');
    if (d.phase === 'model') return fmt(t('ai.downloading'), (d.loaded / 1e6).toFixed(1), (d.total / 1e6).toFixed(0));
    return t('ai.starting');
  }

  /**
   * The Enable / progress / Cancel block of a panel. onReady() runs once the model is loaded (or was already
   * downloaded, in which case it loads lazily on first use).
   */
  function setup(panel, id, onReady) {
    var btn = panel.querySelector('[data-ai-enable="' + id + '"]'), prog = panel.querySelector('[data-ai-progress]'),
        bar = prog && prog.querySelector('.ai-progress > span'), cancel = panel.querySelector('[data-ai-cancel]'),
        status = panel.querySelector('[data-ai-status]');
    var label = btn && btn.getAttribute('data-ai-label') || 'ai.enable';
    function paintBtn() { if (btn) setText(btn, fmt(t(label), sizeMB(id))); }
    paintBtn();
    document.addEventListener('rasoi:lang', paintBtn);
    function onProgress(d) {
      if (prog) prog.hidden = false;
      if (bar) bar.style.width = (d.total ? Math.min(100, (d.loaded / d.total) * 100) : 5).toFixed(1) + '%';
      setText(status, progressText(d));
    }
    function start() {
      if (btn) btn.hidden = true;
      if (prog) prog.hidden = false;
      setText(status, t('ai.runtime'));
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      var e = engine(id, onProgress);
      return e.ready.then(function () {
        if (prog) prog.hidden = true;
        setText(status, t('ai.ready'));
        onReady(e);
      }, function (err) {
        if (prog) prog.hidden = true;
        if (btn) btn.hidden = false;
        setText(status, err.message === 'cancelled' ? t('ai.cancelled') : fmt(t('ai.failed'), errText(err)));
        throw err;
      });
    }
    if (btn) btn.addEventListener('click', function () { start().catch(function () {}); });
    if (cancel) cancel.addEventListener('click', function () { drop(id, 'cancelled'); });
    isSaved(id).then(function (saved) {
      if (saved && prefs()[id] !== false) { if (btn) btn.hidden = true; setText(status, t('ai.saved')); onReady(null); }
    });
    return { start: start, ensure: function () { return engines[id] ? engines[id].ready.then(function () { return engines[id]; }) : start().then(function () { return engines[id]; }); } };
  }

  // ---------------------------------------------------------------- Smart Scan: photo -> crops -> kitchen keys
  /** canvas (upright, longest side <= 768) -> Promise of {ticked, chips, top, ms, ep, views} from the scan worker.
      The crops are drawn here (the worker has no DOM in older browsers) and sent as RGBA, 224 x 224 each. */
  function scanCanvas(e, canvas) {
    var S = A.SCAN, size = S.size, boxes = A.scanViews(canvas.width, canvas.height), c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    var views = boxes.map(function (b) {
      g.clearRect(0, 0, size, size);
      g.drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, size, size);
      return { kind: b.kind, rgba: g.getImageData(0, 0, size, size).data.buffer };
    });
    var opts = window.__RASOI_SCAN_DEBUG__ ? { debug: true, cal: window.__RASOI_SCAN_CAL__ || null } : {};
    return e.call('scan', { views: views, size: size, debug: !!opts.debug, cal: opts.cal || null }, views.map(function (v) { return v.rgba; })).then(function (r) {
      if (opts.debug) window.__RASOI_SCAN_LAST__ = { embeds: r.embeds, kinds: r.kinds };
      delete r.embeds; delete r.kinds;
      return r;
    });
  }
  function canvasFrom(file) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
      var s = A.fitSize(bmp.width, bmp.height, 768), c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
      c.getContext('2d').drawImage(bmp, 0, 0, s.w, s.h);
      if (bmp.close) bmp.close();
      return c;
    });
  }

  // ---------------------------------------------------------------- "What can I cook?": fridge photo -> pantry ticks
  function fridge(panel) {
    var uses = panel.querySelectorAll('[data-ai-use]'), inputs = panel.querySelectorAll('[data-ai-photo]'), status = panel.querySelector('[data-ai-status]'),
        preview = panel.querySelector('[data-ai-preview]'), form = panel.querySelector('[data-ai-confirm]'),
        list = form.querySelector('[data-ai-found]'), also = form.querySelector('[data-ai-also]');
    var ctl = setup(panel, 'scan', function () { uses.forEach(function (u) { u.hidden = false; }); });
    var url = null;
    function pantry() { return R.Pantry && R.Pantry.data(); }
    function reset() { form.hidden = true; list.textContent = ''; setText(also, ''); }
    form.querySelector('[data-ai-discard]').addEventListener('click', function () {
      reset(); preview.hidden = true; if (url) { URL.revokeObjectURL(url); url = null; } setText(status, t('ai.ready'));
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var keys = Array.prototype.slice.call(list.querySelectorAll('input:checked:not(:disabled)')).map(function (c) { return c.value; });
      if (R.Pantry && keys.length) R.Pantry.add(keys);
      if (R.toast) R.toast(fmt(t('ai.fridge.added'), keys.length));
      reset();
    });
    inputs.forEach(function (input) { input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file || !/^image\//.test(file.type)) return;
      reset();
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(file); preview.src = url; preview.hidden = false;
      setText(status, t('ai.fridge.looking'));
      Promise.all([ctl.ensure(), canvasFrom(file)]).then(function (r) { return scanCanvas(r[0], r[1]); }).then(function (res) {
        var d = pantry() || { keys: {}, hi: {}, alias: {} };
        var have = R.Pantry ? R.Pantry.have() : [];
        // Sure items come ticked; "Not sure" ones are listed unticked. Only keys the recipes use can tick the pantry.
        var items = res.ticked.map(function (x) { return { key: x.key, score: x.score, sure: true }; })
          .concat(res.chips.map(function (x) { return { key: x.key, score: x.score, sure: false }; }))
          .filter(function (x) { return d.keys[x.key] !== undefined; });
        panel.setAttribute('data-ai-last', JSON.stringify({ found: items.filter(function (x) { return x.sure; }).map(function (x) { return x.key; }), chips: items.filter(function (x) { return !x.sure; }).map(function (x) { return x.key; }), ms: res.ms }));
        if (!items.length) { setText(status, t('ai.fridge.none')); }
        items.forEach(function (x) {
          var li = document.createElement('li'), lab = document.createElement('label'), cb = document.createElement('input'), sp = document.createElement('span');
          cb.type = 'checkbox'; cb.className = 'form-check-input'; cb.value = x.key;
          var already = have.indexOf(x.key) !== -1;
          cb.checked = x.sure && !already; cb.disabled = already;
          sp.textContent = R.lang && R.lang() === 'hi' && d.hi[x.key] ? d.hi[x.key] : x.key;
          var conf = document.createElement('span'); conf.className = 'ai-conf';
          conf.textContent = already ? '(' + t('ai.fridge.have') + ')' : (x.sure ? Math.round(x.score * 100) + '%' : t('sc.unsure.short'));
          lab.appendChild(cb); lab.appendChild(sp); lab.appendChild(conf); li.appendChild(lab); list.appendChild(li);
        });
        form.hidden = !items.length;
        if (items.length) setText(status, fmt(t('ai.fridge.found'), items.length));
      }).catch(function (err) { setText(status, fmt(t('ai.failed'), errText(err))); });
    }); });
  }

  // ---------------------------------------------------------------- Scan page (assets/js/scan.js does the UI)
  // Smart Scan stays opt-in: the page works without it (manual picker). Here: enable/download, and describe(canvas).
  function scanPanel(panel) {
    var state = 'off';
    var ctl = setup(panel, 'scan', function (e) { state = e ? 'ready' : 'saved'; document.dispatchEvent(new CustomEvent('rasoi:scan-ai', { detail: { state: state } })); });
    R.ScanAI = {
      state: function () { return state; },
      engine: function () { var e = engines.scan; return 'scan:' + A.SCAN.model.name + (e && e.info ? ':' + e.info.ep : ''); },
      enable: function () { return ctl.start(); },
      /** canvas (already rotated + downscaled) -> Promise of {ticked, chips, top, ms}. */
      describe: function (canvas) {
        return ctl.ensure().then(function (e) { state = 'ready'; return scanCanvas(e, canvas); });
      },
      cancel: function () { drop('scan', 'cancelled'); }
    };
    document.dispatchEvent(new CustomEvent('rasoi:scan-ai', { detail: { state: state } }));
  }

  // ---------------------------------------------------------------- voice cook mode (Whistle + speech synthesis)
  function voice(panel) {
    var status = panel.querySelector('[data-ai-status]'), readBtn = panel.querySelector('[data-voice-read]'),
        ptt = panel.querySelector('[data-voice-ptt]'), listenBtn = panel.querySelector('[data-voice-listen]'),
        heardEl = panel.querySelector('[data-voice-heard]');
    var synth = window.speechSynthesis, speaking = false, reading = false;
    try { reading = localStorage.getItem('rasoi.voice.read') === '1'; } catch (e) {}

    function speak(text) {
      if (!synth || !text) return;
      try {
        synth.cancel();
        var u = new SpeechSynthesisUtterance(text);
        var hiv = R.lang && R.lang() === 'hi' && /[\u0900-\u097F]/.test(text);   // Hindi steps are read in Hindi
        u.lang = hiv ? 'hi-IN' : 'en-IN'; u.rate = 0.95;
        var v = hiv ? synth.getVoices().filter(function (x) { return /^hi/i.test(x.lang); })[0]
                    : (synth.getVoices().filter(function (x) { return /^en[-_]IN/i.test(x.lang); })[0] || synth.getVoices().filter(function (x) { return /^en/i.test(x.lang); })[0]);
        if (v) u.voice = v;
        u.onstart = function () { speaking = true; };
        u.onend = u.onerror = function () { speaking = false; };
        synth.speak(u);
      } catch (e) { speaking = false; }
    }
    if (readBtn) {
      if (!synth) readBtn.hidden = true;
      readBtn.setAttribute('aria-pressed', reading ? 'true' : 'false');
      readBtn.addEventListener('click', function () {
        reading = !reading;
        readBtn.setAttribute('aria-pressed', reading ? 'true' : 'false');
        try { localStorage.setItem('rasoi.voice.read', reading ? '1' : '0'); } catch (e) {}
        if (reading && R.Cook) speak(R.Cook.text()); else if (synth) synth.cancel();
      });
    }
    document.addEventListener('rasoi:cookstep', function (ev) { if (reading && ev.detail && ev.detail.moved) speak(ev.detail.text); });

    function act(cmd) {
      var C = R.Cook;
      if (!C || !cmd) return false;
      if (cmd === 'next') C.next();
      else if (cmd === 'back') C.back();
      else if (cmd === 'repeat') speak(C.text());
      else if (cmd === 'start-timer') { if (!C.startTimer()) { setText(status, t('ai.voice.notimer')); speak(t('ai.voice.notimer')); } }
      else if (cmd === 'stop-timer') { if (synth) synth.cancel(); if (!C.stopTimer()) setText(status, t('ai.voice.notrunning')); }
      return true;
    }
    function handle(text) {
      var p = A.parseVoiceCommand(text);
      panel.setAttribute('data-voice-last', JSON.stringify({ heard: p.heard, cmd: p.cmd }));
      if (!p.heard) return;
      setText(heardEl, fmt(t(p.cmd ? 'ai.voice.heard' : 'ai.voice.unknown'), p.heard));
      if (p.cmd) act(p.cmd);
    }
    // Lets the page (and tests) feed a transcript straight in, without a microphone.
    panel.addEventListener('rasoi:transcript', function (ev) { handle(ev.detail); });

    var eng = null;
    var ctl = setup(panel, 'whistle', function (e) {
      eng = e; ptt.hidden = false; listenBtn.hidden = false;
    });
    function transcribe(pcm) {
      return ctl.ensure().then(function (e) {
        var copy = new Float32Array(pcm);
        return e.call('transcribe', { pcm: copy.buffer, language: 'en', keywords: A.VOICE_KEYWORDS }, [copy.buffer]);
      }).then(function (r) { handle(r.result && r.result.text); }, function (err) { setText(status, fmt(t('ai.failed'), errText(err))); });
    }
    panel.__transcribe = transcribe;   // for the browser tests (feed 16 kHz PCM)

    // Microphone -> 16 kHz mono frames.
    var mic = null;   // {stream, ctx, node, onFrame}
    function openMic(onFrame) {
      if (mic) { mic.onFrame = onFrame; return Promise.resolve(mic); }
      return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
        var AC = window.AudioContext || window.webkitAudioContext, ctx;
        try { ctx = new AC({ sampleRate: 16000 }); } catch (e) { ctx = new AC(); }
        var src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), sink = ctx.createGain();
        sink.gain.value = 0;
        mic = { stream: stream, ctx: ctx, node: node, onFrame: onFrame };
        node.onaudioprocess = function (ev) {
          var f = A.downsample(new Float32Array(ev.inputBuffer.getChannelData(0)), ctx.sampleRate, 16000);
          if (mic && mic.onFrame && !speaking) mic.onFrame(f);
        };
        src.connect(node); node.connect(sink); sink.connect(ctx.destination);
        return mic;
      });
    }
    function closeMic() {
      if (!mic) return;
      try { mic.node.disconnect(); mic.stream.getTracks().forEach(function (x) { x.stop(); }); mic.ctx.close(); } catch (e) {}
      mic = null;
    }
    function micError(err) { setText(status, fmt(t('ai.voice.nomic'), err && err.message || String(err))); listening = false; listenBtn.setAttribute('aria-pressed', 'false'); closeMic(); }

    // Push-to-talk: hold the button, let go, it transcribes what you said.
    var chunks = null;
    function pttStart(ev) {
      ev.preventDefault();
      if (listening) return;
      chunks = [];
      ptt.setAttribute('aria-pressed', 'true');
      openMic(function (f) { if (chunks) chunks.push(f); }).then(function () { setText(status, t('ai.voice.listening')); }, micError);
    }
    function pttEnd() {
      if (!chunks) return;
      var parts = chunks; chunks = null;
      ptt.setAttribute('aria-pressed', 'false');
      closeMic();
      var n = parts.reduce(function (s, p) { return s + p.length; }, 0);
      if (n < 3200) return;
      var pcm = new Float32Array(Math.min(n, 16000 * 30)), at = 0;
      parts.forEach(function (p) { if (at + p.length <= pcm.length) { pcm.set(p, at); at += p.length; } });
      setText(status, t('ai.voice.thinking'));
      transcribe(pcm);
    }
    ptt.addEventListener('pointerdown', pttStart);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { ptt.addEventListener(n, pttEnd); });
    ptt.addEventListener('keydown', function (ev) { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) pttStart(ev); });
    ptt.addEventListener('keyup', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') pttEnd(); });

    // Hands-free: listen continuously, cut utterances on pauses, transcribe each one.
    var listening = false, seg = null, busy = false;
    listenBtn.addEventListener('click', function () {
      listening = !listening;
      listenBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
      if (!listening) { closeMic(); setText(status, t('ai.ready')); return; }
      seg = A.createSegmenter({ sampleRate: 16000 });
      openMic(function (f) {
        var u = seg.push(f);
        if (u && !busy) { busy = true; transcribe(u).then(function () { busy = false; if (listening) setText(status, t('ai.voice.listening')); }); }
      }).then(function () { setText(status, t('ai.voice.listening')); }, micError);
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && listening) listenBtn.click(); });
  }

  // ---------------------------------------------------------------- kitchen quick add: hold to dictate (Whistle, English)
  // Only a fallback: shown when the browser has no Web Speech recognition and the Whistle model is already saved.
  // The transcript goes to the kitchen page as a "rasoi:dictation" event; audio never leaves the device.
  function dictate(panel) {
    panel.hidden = true;
    if (window.SpeechRecognition || window.webkitSpeechRecognition) return;
    var status = panel.querySelector('[data-ai-status]'), ptt = panel.querySelector('[data-dictate-ptt]');
    isSaved('whistle').then(function (saved) {
      if (!saved || prefs().whistle === false) return;
      panel.hidden = false;
      document.dispatchEvent(new CustomEvent('rasoi:dictate-ready'));
      var ctl = setup(panel, 'whistle', function () {});
      var mic = null, chunks = null;
      function stop() { if (!mic) return; try { mic.node.disconnect(); mic.stream.getTracks().forEach(function (x) { x.stop(); }); mic.ctx.close(); } catch (e) {} mic = null; }
      function down(ev) {
        ev.preventDefault();
        if (chunks) return;
        chunks = []; ptt.setAttribute('aria-pressed', 'true');
        navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
          var AC = window.AudioContext || window.webkitAudioContext, ctx;
          try { ctx = new AC({ sampleRate: 16000 }); } catch (e) { ctx = new AC(); }
          var src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), sink = ctx.createGain();
          sink.gain.value = 0;
          mic = { stream: stream, ctx: ctx, node: node };
          node.onaudioprocess = function (e2) { if (chunks) chunks.push(A.downsample(new Float32Array(e2.inputBuffer.getChannelData(0)), ctx.sampleRate, 16000)); };
          src.connect(node); node.connect(sink); sink.connect(ctx.destination);
          setText(status, t('k.listening'));
        }, function (err) { chunks = null; ptt.setAttribute('aria-pressed', 'false'); setText(status, fmt(t('ai.voice.nomic'), err && err.message || String(err))); });
      }
      function up() {
        if (!chunks) return;
        var parts = chunks; chunks = null; ptt.setAttribute('aria-pressed', 'false'); stop();
        var n = parts.reduce(function (a, p) { return a + p.length; }, 0);
        if (n < 3200) return;
        var pcm = new Float32Array(Math.min(n, 16000 * 30)), at = 0;
        parts.forEach(function (p) { if (at + p.length <= pcm.length) { pcm.set(p, at); at += p.length; } });
        setText(status, t('ai.voice.thinking'));
        ctl.ensure().then(function (e) { return e.call('transcribe', { pcm: pcm.buffer, language: 'en' }, [pcm.buffer]); })
          .then(function (r) { setText(status, ''); document.dispatchEvent(new CustomEvent('rasoi:dictation', { detail: (r.result && r.result.text) || '' })); },
                function (err) { setText(status, fmt(t('ai.failed'), errText(err))); });
      }
      ptt.addEventListener('pointerdown', down);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { ptt.addEventListener(n, up); });
    });
  }

  // ---------------------------------------------------------------- settings page: models, storage, delete
  function settings(panel) {
    var listEl = panel.querySelector('[data-ai-models]'), storage = panel.querySelector('[data-ai-storage]');
    function refreshStorage() {
      if (!storage || !navigator.storage || !navigator.storage.estimate) return;
      navigator.storage.estimate().then(function (s) { setText(storage, fmt(t('ai.models.storage'), (s.usage / 1e6).toFixed(1))); });
    }
    // The scan model, the voice model, and (only while it is still saved) the pre-v3.5 scan model, so it can be deleted.
    ['scan', 'whistle', 'mirage'].forEach(function (id) {
      var m = spec(id), legacy = id === 'mirage', li = document.createElement('li'), name = document.createElement('div'), st = document.createElement('p');
      li.setAttribute('data-ai-model', id);
      var strong = document.createElement('strong'); name.appendChild(strong);
      var use = document.createElement('p'); use.className = 'hint'; use.setAttribute('data-ai-model-use', ''); name.appendChild(use);
      var meta = document.createElement('p'); meta.className = 'hint'; name.appendChild(meta);
      st.className = 'ai-status'; st.setAttribute('data-ai-model-status', '');
      var actions = document.createElement('div'); actions.className = 'ai-row';
      var dl = document.createElement('button'); dl.type = 'button'; dl.className = 'btn btn-sm btn-outline-ink'; dl.setAttribute('data-ai-download', id);
      var del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-sm btn-danger-quiet'; del.setAttribute('data-ai-delete', id);
      actions.appendChild(dl); actions.appendChild(del);
      li.appendChild(name); li.appendChild(st); li.appendChild(actions); listEl.appendChild(li);
      function paint() {
        setText(strong, legacy ? t('ai.model.old') : modelName(id)); setText(use, legacy ? fmt(t('ai.model.old.use'), sizeMB(id)) : t(m.useKey));
        setText(meta, fmt(t('ai.model.meta'), (m.size / 1e6).toFixed(1), m.revision.slice(0, 7)));
        setText(dl, fmt(t('ai.models.download'), sizeMB(id))); setText(del, t('ai.models.delete'));
        return isSaved(id).then(function (saved) {
          li.setAttribute('data-saved', saved ? '1' : '0'); setText(st, t(saved ? 'ai.models.saved' : 'ai.models.notsaved'));
          dl.hidden = saved || legacy; del.hidden = !saved; if (legacy) li.hidden = !saved; refreshStorage();
        });
      }
      dl.addEventListener('click', function () {
        dl.disabled = true;
        engine(id, function (d) { setText(st, progressText(d)); }).ready.then(function () { drop(id, 'done'); dl.disabled = false; return paint(); }, function (err) { dl.disabled = false; setText(st, fmt(t('ai.failed'), errText(err))); });
      });
      del.addEventListener('click', function () { removeModel(id).then(paint).then(function () { if (R.toast) R.toast(fmt(t('ai.models.deleted'), t(id === 'whistle' ? 'ai.model.voice' : (legacy ? 'ai.model.old' : 'ai.model.scan')))); }); });
      paint();
      document.addEventListener('rasoi:lang', paint);
    });
  }

  roots.forEach(function (r) {
    var kind = r.getAttribute('data-ai');
    if (kind === 'dictate') { dictate(r); return; }
    r.hidden = false;
    if (kind === 'fridge') fridge(r);
    else if (kind === 'scan') scanPanel(r);
    else if (kind === 'voice') voice(r);
    else if (kind === 'settings') settings(r);
  });
  window.RasoiAIPage = { engine: engine, drop: drop, isSaved: isSaved, removeModel: removeModel, supported: supported };
})();
