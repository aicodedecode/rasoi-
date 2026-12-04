/* Rasoi on-device AI: the pure parts (no DOM, no network), shared by the page, the worker and the Node tests.
   - MODELS / RUNTIME: the pinned Cactus 4.0.0 runtime and model files, with sizes and SHA-256.
   - visionToKeys(): Mirage's objects + text (OCR) -> pantry ingredient keys, through the pantry's own
     key list, Hindi names and Hinglish aliases.
   - parseVoiceCommand(): a Whistle transcript -> next / back / repeat / start-timer / stop-timer,
     English plus Hindi and Hinglish words.
   - downsample(), createSegmenter(): microphone audio -> 16 kHz utterances.
   - rgbFromRGBA(), fitSize(): canvas pixels -> what cactus_describe wants. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RasoiAI = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- pinned runtime and models
  var HF = 'https://huggingface.co/Cactus-Compute/';
  var RUNTIME = { version: '4.0.0', js: 'assets/vendor/cactus/4.0.0/cactus.js', wasm: 'assets/vendor/cactus/4.0.0/cactus.wasm',
    jsSha256: 'bb61bcf0c48712bfb9cd0ade8f0748889dfde9944ac308220f42afbc605f82bc',
    wasmSha256: '4198b30795ded7739fe6c9e80bf26d5a844767c081574d40c8dc0487cde8b4b6', wasmSize: 1241703 };
  function model(repo, rev, file, size, sha, kind, label) {
    return { id: file.replace(/\.cact$/, ''), repo: repo, revision: rev, file: file, size: size, sha256: sha, kind: kind, label: label,
             url: HF + repo + '/resolve/' + rev + '/' + file, page: HF + repo };
  }
  var MODELS = {
    // Vision: describe an image, find objects, read text. Bit 4 of cactus_models().
    mirage: model('mirage', '3d03cee88c0acbe4e71b94b567ab14e6e55f40c9', 'mirage.cact', 21611043, '4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237', 4, 'Scan model'),
    // Speech to text with word timestamps (en, de, fr, es, it, nl, pl: no Hindi). Bit 2.
    whistle: model('whistle', '88cb00eeb8928ddbcd410b491584f938ba030b07', 'whistle.cact', 16919407, 'b6e02f048568ac5d01a2042556c658061e699acbc0aa2a1439f52f3d461dffeb', 2, 'Voice model')
  };
  var CACHE = 'cactus-models-4.0.0';   // Cache Storage name; not "rasoi-…", so app updates never delete the models
  function mb(bytes) { return String(Math.round(bytes / 1e6)); }

  // ---------------------------------------------------------------- text helpers
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s'-]/g, ' ').replace(/['-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    if (a === b) return 0;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function forms(w) { return [w, w.replace(/ies$/, 'y'), w.replace(/oes$/, 'o'), w.replace(/es$/, ''), w.replace(/s$/, '')]; }

  // ---------------------------------------------------------------- vision -> pantry keys
  // What Mirage calls things in a fridge or on a shelf -> the pantry's ingredient key.
  var VISION_ALIAS = {
    'pepper': 'capsicum', 'peppers': 'capsicum', 'bell pepper': 'capsicum', 'sweet pepper': 'capsicum', 'red pepper': 'capsicum', 'green pepper': 'capsicum', 'yellow pepper': 'capsicum',
    'chili': 'green chilli', 'chilli': 'green chilli', 'chilies': 'green chilli', 'chillies': 'green chilli', 'chili pepper': 'green chilli', 'green chili': 'green chilli',
    'green chilli': 'green chilli', 'jalapeno': 'green chilli', 'red chili': 'dried red chilli', 'dried chili': 'dried red chilli',
    'cherry tomato': 'tomato', 'cherry tomatoes': 'tomato', 'tomatoes': 'tomato', 'onions': 'onion', 'red onion': 'onion', 'shallot': 'onion',
    'scallion': 'spring onion', 'scallions': 'spring onion', 'green onion': 'spring onion', 'spring onions': 'spring onion',
    'potatoes': 'potato', 'baby potato': 'baby potatoes', 'green bean': 'french beans', 'green beans': 'french beans', 'beans': 'french beans', 'string beans': 'french beans',
    'peas': 'green peas', 'pea': 'green peas', 'pea pod': 'green peas', 'eggs': 'egg', 'egg carton': 'egg', 'lime': 'lemon', 'limes': 'lemon', 'lemons': 'lemon',
    'yogurt': 'curd', 'yoghurt': 'curd', 'curd': 'curd', 'cottage cheese': 'paneer', 'paneer': 'paneer', 'cilantro': 'coriander leaves', 'coriander': 'coriander leaves',
    'mint': 'mint', 'eggplant': 'brinjal', 'aubergine': 'brinjal', 'cabbage': 'cabbage', 'cauliflower': 'cauliflower', 'spinach': 'spinach', 'leafy greens': 'spinach',
    'carrot': 'carrot', 'carrots': 'carrot', 'ginger root': 'ginger', 'garlic bulb': 'garlic', 'mango': 'mango', 'mangoes': 'mango',
    'chicken breast': 'chicken', 'raw chicken': 'chicken', 'meat': 'mutton', 'lamb': 'mutton', 'goat meat': 'mutton', 'shrimp': 'prawns', 'prawn': 'prawns',
    'butter': 'butter', 'cream': 'cream', 'milk': 'milk', 'milk carton': 'milk', 'milk bottle': 'milk', 'coconut': 'coconut', 'bread': 'bread', 'loaf': 'bread',
    'rice': 'rice', 'noodles': 'noodles', 'cashew': 'cashews', 'almond': 'almonds', 'raisin': 'raisins', 'peanuts': 'peanut',
    // v3.4 (Scan): fruit and Indian vegetables Mirage names in English; only used when the caller's keys know them
    'apple': 'apple', 'apples': 'apple', 'banana': 'banana', 'bananas': 'banana', 'orange': 'orange', 'oranges': 'orange', 'grape': 'grapes', 'grapes': 'grapes',
    'watermelon': 'watermelon', 'papaya': 'papaya', 'pomegranate': 'pomegranate', 'guava': 'guava', 'okra': 'bhindi', 'lady finger': 'bhindi', 'ladies finger': 'bhindi',
    'bottle gourd': 'lauki', 'bitter gourd': 'bitter gourd', 'bitter melon': 'bitter gourd', 'pumpkin': 'pumpkin', 'squash': 'pumpkin', 'beet': 'beetroot', 'beets': 'beetroot', 'beetroot': 'beetroot',
    'radish': 'mooli', 'daikon': 'mooli', 'white radish': 'mooli', 'corn': 'sweet corn kernel', 'sweet corn': 'sweet corn kernel', 'corn cob': 'sweet corn kernel',
    'mushroom': 'button mushroom', 'mushrooms': 'button mushroom', 'cucumbers': 'cucumber', 'chilli pepper': 'green chilli',
    'tofu': 'firm tofu', 'drumsticks': 'drumstick', 'moringa': 'drumstick', 'ginger': 'ginger', 'garlic': 'garlic', 'coconuts': 'coconut', 'lemon': 'lemon',
    'fish fillet': 'fish', 'salmon': 'fish', 'yoghurt cup': 'curd', 'dates': 'dates'
  };
  // Containers, furniture and scene words Mirage reports that are never ingredients.
  var NON_FOOD = /^(bowl|plate|dish|pan|pot|jar|bottle|pitcher|jug|glass|cup|mug|can|tin|box|carton|container|lid|bag|packet|package|shelf|drawer|rack|refrigerator|fridge|freezer|display case|case|door|table|counter|countertop|tray|basket|cloth|towel|spoon|fork|knife|hand|person|label|sign|text|logo|wall|floor|light|food|vegetables?|fruits?|produce|groceries|leaf|leaves|object|item)$/;
  // Words worth biasing Mirage towards (cactus_describe "keywords"): visible pantry things, not salt or spices.
  var VISION_VOCAB = ['tomato', 'onion', 'potato', 'capsicum', 'bell pepper', 'green chilli', 'carrot', 'cauliflower', 'cabbage', 'spinach', 'green peas', 'french beans',
    'brinjal', 'eggplant', 'cucumber', 'lemon', 'lime', 'ginger', 'garlic', 'coriander', 'mint', 'curry leaves', 'spring onion', 'methi leaves', 'mustard greens',
    'paneer', 'milk', 'curd', 'yogurt', 'butter', 'cream', 'ghee', 'egg', 'chicken', 'fish', 'prawns', 'mutton', 'rice', 'atta', 'besan', 'bread', 'pav', 'coconut',
    'mango', 'cashews', 'almonds', 'raisins', 'peanut', 'jaggery', 'tamarind', 'noodles', 'poha', 'sooji', 'makhana', 'khoya', 'toor dal', 'moong dal', 'chana dal',
    'urad dal', 'rajma', 'chickpeas', 'mushroom', 'bottle', 'bowl', 'plate', 'jar'];

  /** Strict word -> key (for OCR text): exact key or plural, Hindi name, Hinglish alias, or one typo in a long word. */
  function strictKey(w, ctx) {
    var keys = ctx.keys || {}, alias = ctx.alias || {}, hi = ctx.hi || {}, f = forms(w), i, k;
    for (i = 0; i < f.length; i++) if (f[i] && Object.prototype.hasOwnProperty.call(keys, f[i])) return f[i];
    for (k in hi) if (norm(hi[k]) === w) return k;
    for (i = 0; i < f.length; i++) if (alias[f[i]] && keys[alias[f[i]]] !== undefined) return alias[f[i]];
    if (w.length >= 5 && /^[a-z]+$/.test(w)) {
      for (k in keys) if (Math.abs(k.length - w.length) <= 1 && lev(w, k) <= 1) return k;
    }
    return null;
  }
  /** Object label -> key: vision synonyms, strict match, a key inside the label ("milk carton"), the pantry's own matcher. */
  function labelKey(label, ctx) {
    var keys = ctx.keys || {}, l = norm(label);
    if (!l || NON_FOOD.test(l)) return null;
    var a = VISION_ALIAS[l];
    if (a) return keys[a] !== undefined ? a : null;
    var k = strictKey(l, ctx);
    if (k) return k;
    var best = null;
    Object.keys(keys).forEach(function (key) {
      if ((' ' + l + ' ').indexOf(' ' + key + ' ') !== -1 && (!best || key.length > best.length)) best = key;
    });
    if (best) return best;
    if (ctx.matchKey) {
      k = ctx.matchKey(l, keys, ctx.hi, ctx.alias);
      if (k && keys[k] !== undefined && (k.indexOf(l) !== -1 || l.indexOf(k) !== -1 || lev(l, k) <= 1)) return k;
    }
    return null;
  }

  /**
   * Mirage result -> [{key, score, count, labels, source}] best first (most seen, then most confident).
   * ctx: {keys: {key: n}, hi: {key: 'हिंदी'}, alias: {hinglish: key}, matchKey: Rasoi.matchKey}
   * opts: {minScore: 0.3, withUnknown: false} — withUnknown returns {found, unknown} where unknown lists food
   * Mirage saw that no recipe uses (so the page can say so instead of silently dropping it).
   */
  function visionToKeys(result, ctx, opts) {
    opts = opts || {}; ctx = ctx || {};
    var min = typeof opts.minScore === 'number' ? opts.minScore : 0.3;
    var acc = {}, unknown = [];
    function add(key, label, score, source) {
      var x = acc[key] || (acc[key] = { key: key, score: 0, count: 0, labels: [], source: source });
      x.count++; x.score = Math.max(x.score, score);
      if (x.labels.indexOf(label) === -1) x.labels.push(label);
      if (x.source !== source) x.source = 'both';
    }
    function conf(o) { return typeof o.score === 'number' ? o.score : 0.5; }
    if (result && typeof result === 'object') {
      (Array.isArray(result.objects) ? result.objects : []).forEach(function (o) {
        if (!o || typeof o.name !== 'string' || conf(o) < min) return;
        var k = labelKey(o.name, ctx), l = norm(o.name);
        if (k) add(k, l, conf(o), 'object');
        else if (l && !NON_FOOD.test(l) && unknown.indexOf(l) === -1) unknown.push(l);
      });
      (Array.isArray(result.text) ? result.text : []).forEach(function (o) {
        if (!o || typeof o.string !== 'string' || conf(o) < min) return;
        var words = norm(o.string).split(' ').filter(function (w) { return w.length >= 3 || /[\u0900-\u097f]/.test(w); });
        var used = {};
        for (var i = 0; i < words.length; i++) {          // two-word names first ("toor dal", "green chilli")
          if (i + 1 < words.length) {
            var k2 = strictKey(words[i] + ' ' + words[i + 1], ctx);
            if (k2) { add(k2, words[i] + ' ' + words[i + 1], conf(o), 'text'); used[i] = used[i + 1] = 1; continue; }
          }
          if (used[i]) continue;
          var k1 = strictKey(words[i], ctx);
          if (k1) add(k1, words[i], conf(o), 'text');
        }
      });
    }
    var found = Object.keys(acc).map(function (k) { return acc[k]; })
      .sort(function (a, b) { return b.count - a.count || b.score - a.score || (a.key < b.key ? -1 : 1); });
    return opts.withUnknown ? { found: found, unknown: unknown } : found;
  }
  function visionKeywords(keys) {
    keys = keys || {};
    return VISION_VOCAB.filter(function (w) {
      var k = VISION_ALIAS[w] || w;
      return keys[k] !== undefined || /^(bowl|plate|bottle|jar|cucumber|mushroom|eggplant|lime|yogurt|bell pepper|coriander|pav)$/.test(w);
    }).slice(0, 100);
  }

  // ---------------------------------------------------------------- voice commands
  function set(list) { var o = {}; list.forEach(function (w) { o[w] = 1; }); return o; }
  var TIMER = set(['timer', 'timers', 'tiger', 'tigers', 'tenger', 'timing', 'time', 'dimer', 'taimer', 'tymer', 'टाइमर', 'टाइम']);
  var START = set(['start', 'begin', 'set', 'go', 'on', 'shuru', 'chalu', 'chalao', 'शुरू', 'चालू', 'चलाओ']);
  var STOP = set(['stop', 'pause', 'cancel', 'halt', 'off', 'band', 'bandh', 'ruko', 'roko', 'rok', 'rukho', 'रुको', 'रोको', 'रोक', 'बंद']);
  var NEXT = set(['next', 'continue', 'forward', 'onward', 'onwards', 'agla', 'agle', 'aage', 'aagey', 'age', 'अगला', 'अगले', 'आगे']);
  var BACK = set(['back', 'previous', 'prev', 'peeche', 'piche', 'peechhe', 'pichla', 'pichhla', 'पीछे', 'पिछला', 'वापस']);
  var REPEAT = set(['repeat', 'again', 'dobara', 'dubara', 'phir', 'fir', 'दोबारा', 'फिर']);
  /** English is what Whistle understands; the Hindi words still work if a transcript (or a future model) returns them. */
  var VOICE_KEYWORDS = ['next', 'next step', 'back', 'go back', 'previous', 'repeat', 'again', 'start timer', 'stop timer', 'pause timer', 'stop', 'timer'];

  function isTimer(w) { return !!TIMER[w] || (/^[td]/.test(w) && w.length >= 4 && w.length <= 6 && lev(w, 'timer') <= 1); }
  /** Transcript -> {cmd: 'next'|'back'|'repeat'|'start-timer'|'stop-timer'|null, heard}. Long sentences are chatter, not commands. */
  function parseVoiceCommand(text) {
    var heard = norm(text), words = heard ? heard.split(' ') : [];
    var res = { cmd: null, heard: heard };
    if (!words.length || words.length > 6) return res;
    var timer = words.some(isTimer), stop = words.some(function (w) { return STOP[w]; });
    if (timer) { res.cmd = stop ? 'stop-timer' : 'start-timer'; return res; }
    if (stop && words.length <= 3) { res.cmd = 'stop-timer'; return res; }
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (NEXT[w]) { res.cmd = 'next'; return res; }
      if (BACK[w]) { res.cmd = 'back'; return res; }
      if (REPEAT[w]) { res.cmd = 'repeat'; return res; }
    }
    return res;
  }

  // ---------------------------------------------------------------- audio
  /** Box-filter downsample (mono). Returns the input itself when the rates match. */
  function downsample(input, from, to) {
    if (from === to) return input;
    var ratio = from / to, n = Math.floor(input.length / ratio), out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio)), s = 0;
      for (var j = a; j < b; j++) s += input[j];
      out[i] = b > a ? s / (b - a) : 0;
    }
    return out;
  }
  /**
   * Energy-based utterance splitter for hands-free listening. push(frame) returns a Float32Array (one utterance:
   * a little audio before the speech, the speech, the trailing pause) when the speaker stops, else null.
   * opts: {sampleRate: 16000, minSpeech: 0.25, endSilence: 0.5, maxSeconds: 4, preRoll: 0.2}
   */
  function createSegmenter(opts) {
    opts = opts || {};
    var sr = opts.sampleRate || 16000, minSpeech = (opts.minSpeech || 0.25) * sr, endSilence = (opts.endSilence || 0.5) * sr,
        maxLen = (opts.maxSeconds || 4) * sr, preLen = Math.round((opts.preRoll === undefined ? 0.2 : opts.preRoll) * sr);
    var floor = 0.003, pre = [], preN = 0, buf = [], bufN = 0, speech = 0, silence = 0, active = false;
    function concat(parts, n) { var o = new Float32Array(n), at = 0; parts.forEach(function (p) { o.set(p, at); at += p.length; }); return o; }
    function reset() { buf = []; bufN = 0; speech = 0; silence = 0; active = false; }
    return {
      push: function (frame) {
        var s = 0, i;
        for (i = 0; i < frame.length; i++) s += frame[i] * frame[i];
        var rms = Math.sqrt(s / Math.max(1, frame.length)), loud = rms > Math.max(0.02, floor * 4);
        if (!active) {
          if (!loud) {
            floor = rms < floor ? rms : floor + (rms - floor) * 0.02;
            pre.push(frame); preN += frame.length;
            while (pre.length > 1 && preN - pre[0].length >= preLen) { preN -= pre[0].length; pre.shift(); }
            return null;
          }
          active = true; buf = pre.slice(); bufN = preN; pre = []; preN = 0;
        }
        buf.push(frame); bufN += frame.length;
        if (loud) { speech += frame.length; silence = 0; } else silence += frame.length;
        var out = null;
        if (bufN >= maxLen) { out = concat(buf, bufN).subarray(0, maxLen); reset(); return out; }
        if (silence >= endSilence) {
          if (speech >= minSpeech) out = concat(buf, bufN);
          reset();
        }
        return out;
      },
      flush: function () { var out = active && speech >= minSpeech ? concat(buf, bufN) : null; reset(); return out; }
    };
  }

  // ---------------------------------------------------------------- errors -> plain words
  /**
   * Raw runtime / worker error text -> the i18n key of a helpful message that names no engine, model, file or
   * vendor ("ai.err.*"). The raw text can carry internal names (file names, function names), so it is never shown.
   */
  function userError(message) {
    var m = String(message == null ? '' : (message.message || message));
    if (/quota|storage.*full|no space/i.test(m)) return 'ai.err.storage';
    if (/memory|out of bounds|allocation|OOM/i.test(m)) return 'ai.err.memory';
    if (/checksum|does not match|not the expected model|SHA-?256/i.test(m)) return 'ai.err.verify';
    if (/HTTP \d|failed to fetch|networkerror|network|load failed|fetch|offline|aborted/i.test(m)) return 'ai.err.network';
    if (/did not load|worker|importScripts|not loaded|unknown model|WebAssembly|wasm|compile|instantiate/i.test(m)) return 'ai.err.runtime';
    if (/bad image|audio must|image size/i.test(m)) return 'ai.err.input';
    return 'ai.err.generic';
  }

  // ---------------------------------------------------------------- image
  function rgbFromRGBA(rgba) {
    var out = new Uint8Array((rgba.length / 4) * 3);
    for (var i = 0, j = 0; i < rgba.length; i += 4) { out[j++] = rgba[i]; out[j++] = rgba[i + 1]; out[j++] = rgba[i + 2]; }
    return out;
  }
  function fitSize(w, h, max) {
    var s = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
  }

  return { RUNTIME: RUNTIME, MODELS: MODELS, CACHE: CACHE, mb: mb, visionToKeys: visionToKeys, visionKeywords: visionKeywords,
           VISION_ALIAS: VISION_ALIAS, parseVoiceCommand: parseVoiceCommand, VOICE_KEYWORDS: VOICE_KEYWORDS,
           downsample: downsample, createSegmenter: createSegmenter, rgbFromRGBA: rgbFromRGBA, fitSize: fitSize, norm: norm, userError: userError };
});
