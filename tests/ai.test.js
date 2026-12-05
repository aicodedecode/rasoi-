// Node tests for the pure logic behind the on-device AI:
//   assets/js/ai-core.js (Mirage detections -> pantry keys, voice command parser incl. Hindi, audio helpers).
// Run: node tests/ai.test.js
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const C = require('../assets/js/core.js');
const A = require('../assets/js/ai-core.js');

let passed = 0;
function t(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; }
}

const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/recipes.json'), 'utf8')).recipes;

// ---------------------------------------------------------------- Mirage detections -> pantry keys
// The same keys / Hindi names / Hinglish aliases the pantry page reads (api/recipes.json), computed by the PHP catalogue.
const api = JSON.parse(require('child_process').execFileSync('php', ['-r', `require "includes/ingredients.php";
  $d = json_decode(file_get_contents("tools/recipes.json"), true); $k = [];
  foreach ($d["recipes"] as $r) foreach ($r["ingredients"] as $i) { $x = ingredient_key($i["name"], $i["search_term"] ?? null); $k[$x] = ($k[$x] ?? 0) + 1; }
  arsort($k); $hi = []; foreach ($k as $x => $n) if ($h = ingredient_hi($x)) $hi[$x] = $h;
  echo json_encode(["keys" => $k, "alias" => array_filter(ingredient_aliases(), fn($v) => isset($k[$v])), "hi" => $hi], JSON_UNESCAPED_UNICODE);`], { cwd: ROOT }));
const ctx = { keys: api.keys, hi: api.hi, alias: api.alias, matchKey: C.matchKey };
const keysOf = list => list.map(x => x.key);

t('fixture: vegetable bin photo -> tomato, onion, beans (bowl/plate ignored)', () => {
  const r = A.visionToKeys(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/mirage-bin.json'), 'utf8')), ctx);
  const k = keysOf(r);
  assert.ok(k.includes('tomato'), k.join());
  assert.ok(k.includes('french beans'), k.join());
  assert.ok(!k.includes('plate') && !k.includes('bowl'), k.join());
  assert.strictEqual(k[0], 'tomato', 'most-seen first');
  const tom = r.find(x => x.key === 'tomato');
  assert.ok(tom.count >= 5 && tom.score > 0.5 && tom.labels.includes('tomato'));
});
t('fixture: fridge photo -> capsicum ("pepper"), carrot, tomato, onion', () => {
  const r = A.visionToKeys(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/mirage-fridge.json'), 'utf8')), ctx);
  const k = keysOf(r);
  for (const want of ['capsicum', 'carrot', 'tomato', 'onion']) assert.ok(k.includes(want), want + ' in ' + k.join());
  assert.ok(!k.some(x => /display|pitcher|text/.test(x)), k.join());
});
t('things no recipe uses are reported separately, not ticked', () => {
  const r = A.visionToKeys({ objects: [{ name: 'zucchini', score: 0.7 }, { name: 'tomato', score: 0.6 }] }, ctx, { withUnknown: true });
  assert.deepStrictEqual(keysOf(r.found), ['tomato']);
  assert.deepStrictEqual(r.unknown, ['zucchini']);
});
t('vision synonyms: bell pepper, cherry tomatoes, eggs, lime, yogurt, chili', () => {
  const r = A.visionToKeys({ objects: ['bell pepper', 'cherry tomatoes', 'eggs', 'lime', 'yogurt', 'green chili', 'spring onions', 'cauliflower'].map(n => ({ name: n, score: 0.6 })) }, ctx);
  const k = keysOf(r);
  for (const want of ['capsicum', 'tomato', 'egg', 'lemon', 'curd', 'green chilli', 'spring onion', 'cauliflower']) assert.ok(k.includes(want), want + ' in ' + k.join());
});
t('low-confidence detections are dropped', () => {
  const r = A.visionToKeys({ objects: [{ name: 'paneer', score: 0.12 }, { name: 'onion', score: 0.45 }] }, ctx);
  assert.deepStrictEqual(keysOf(r), ['onion']);
});
t('packet text (OCR) in English, Hinglish and Hindi', () => {
  const r = A.visionToKeys({ text: [{ string: 'Amul Fresh Paneer', score: 0.8 }, { string: 'TATA SALT', score: 0.7 }, { string: 'Aashirvaad Atta', score: 0.7 }, { string: 'दही', score: 0.7 }, { string: 'Best before 12/26', score: 0.9 }] }, ctx);
  const k = keysOf(r);
  for (const want of ['paneer', 'salt', 'atta', 'curd']) assert.ok(k.includes(want), want + ' in ' + k.join());
  assert.ok(r.every(x => x.source === 'text'));
  assert.strictEqual(k.length, 4, 'nothing invented from "Best before": ' + k.join());
});
t('OCR does not fuzz short junk into ingredients', () => {
  const r = A.visionToKeys({ text: [{ string: 'ok 50% off', score: 0.9 }, { string: 'LOT 7B', score: 0.9 }] }, ctx);
  assert.deepStrictEqual(r, []);
});
t('keywords for Mirage are ingredient words only, at most 100', () => {
  const kw = A.visionKeywords(api.keys);
  assert.ok(kw.length > 20 && kw.length <= 100, String(kw.length));
  assert.ok(kw.includes('tomato') && kw.includes('paneer') && !kw.includes('water') && !kw.includes('salt'));
});
t('garbage in -> empty list', () => {
  for (const g of [null, undefined, {}, { objects: 'x' }, { objects: [null, { name: 5 }] }]) assert.deepStrictEqual(A.visionToKeys(g, ctx), []);
});

// ---------------------------------------------------------------- voice commands
const cmd = s => A.parseVoiceCommand(s).cmd;
t('English commands (Whistle transcripts as heard)', () => {
  assert.strictEqual(cmd('Next.'), 'next');
  assert.strictEqual(cmd('next step'), 'next');
  assert.strictEqual(cmd('Okay, continue'), 'next');
  assert.strictEqual(cmd('Go back.'), 'back');
  assert.strictEqual(cmd('Previous step.'), 'back');
  assert.strictEqual(cmd('back'), 'back');
  assert.strictEqual(cmd('Repeat.'), 'repeat');
  assert.strictEqual(cmd('say that again'), 'repeat');
  assert.strictEqual(cmd('Start timer.'), 'start-timer');
  assert.strictEqual(cmd('start the timer'), 'start-timer');
  assert.strictEqual(cmd('Stop timer'), 'stop-timer');
  assert.strictEqual(cmd('pause the timer'), 'stop-timer');
  assert.strictEqual(cmd('Stop.'), 'stop-timer');
});
t('mis-heard "timer" (real Whistle outputs): START TENGER, Stop, Tiger', () => {
  assert.strictEqual(cmd('START TENGER.'), 'start-timer');
  assert.strictEqual(cmd('Stop, Tiger.'), 'stop-timer');
  assert.strictEqual(cmd('start timing'), 'start-timer');
});
t('Hindi / Hinglish commands', () => {
  assert.strictEqual(cmd('agla'), 'next');
  assert.strictEqual(cmd('Agla.'), 'next');
  assert.strictEqual(cmd('aage'), 'next');
  assert.strictEqual(cmd('peeche'), 'back');
  assert.strictEqual(cmd('pichla'), 'back');
  assert.strictEqual(cmd('timer shuru'), 'start-timer');
  assert.strictEqual(cmd('timer shuru karo'), 'start-timer');
  assert.strictEqual(cmd('ruko'), 'stop-timer');
  assert.strictEqual(cmd('timer band karo'), 'stop-timer');
  assert.strictEqual(cmd('dobara'), 'repeat');
  assert.strictEqual(cmd('phir se'), 'repeat');
  assert.strictEqual(cmd('अगला'), 'next');
  assert.strictEqual(cmd('पीछे'), 'back');
  assert.strictEqual(cmd('टाइमर शुरू करो'), 'start-timer');
  assert.strictEqual(cmd('रुको'), 'stop-timer');
  assert.strictEqual(cmd('दोबारा'), 'repeat');
});
t('chatter is not a command', () => {
  for (const s of ['', '   ', 'I am not ready yet', 'the next day we went to the market and bought onions', 'Thank you.', 'hmm', 'Previously on the show', 'backyard'])
    assert.strictEqual(cmd(s), null, s);
});
t('heard text is normalised', () => assert.strictEqual(A.parseVoiceCommand('  NEXT!! ').heard, 'next'));
t('keywords for Whistle cover the commands', () => {
  const kw = A.VOICE_KEYWORDS;
  for (const w of ['next', 'back', 'repeat', 'start timer', 'stop timer']) assert.ok(kw.includes(w), w);
  assert.ok(kw.length <= 100 && kw.every(k => k && !/\n/.test(k)));
});

// ---------------------------------------------------------------- audio + image helpers
t('downsample 48 kHz -> 16 kHz keeps duration and averages', () => {
  const x = new Float32Array(48000).map((_, i) => (i % 3) - 1);  // -1, 0, 1 repeating: averages to 0
  const y = A.downsample(x, 48000, 16000);
  assert.strictEqual(y.length, 16000);
  assert.ok(Math.abs(y[100]) < 1e-6);
  assert.strictEqual(A.downsample(x, 16000, 16000), x);
  assert.strictEqual(A.downsample(new Float32Array(44100), 44100, 16000).length, 16000);
});
t('segmenter: silence, a 0.6 s word, silence -> one utterance', () => {
  const seg = A.createSegmenter({ sampleRate: 16000 });
  const frame = (amp, n = 1600) => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = amp * Math.sin(i / 3); return f; };
  const out = [];
  for (let i = 0; i < 10; i++) { const u = seg.push(frame(0.001)); if (u) out.push(u); }
  for (let i = 0; i < 6; i++) { const u = seg.push(frame(0.3)); if (u) out.push(u); }
  for (let i = 0; i < 10; i++) { const u = seg.push(frame(0.001)); if (u) out.push(u); }
  assert.strictEqual(out.length, 1);
  assert.ok(out[0].length >= 9600 && out[0].length <= 16000 * 2, String(out[0].length));
});
t('segmenter: a click shorter than a word is ignored; long talk is cut at maxSeconds', () => {
  const seg = A.createSegmenter({ sampleRate: 16000, maxSeconds: 3 });
  const f = (amp) => new Float32Array(1600).map((_, i) => amp * Math.sin(i / 3));
  let got = [];
  got.push(seg.push(f(0.4)));
  for (let i = 0; i < 10; i++) got.push(seg.push(f(0.0005)));
  assert.ok(got.every(x => !x), 'click ignored');
  got = [];
  for (let i = 0; i < 40; i++) { const u = seg.push(f(0.3)); if (u) got.push(u); }
  assert.ok(got.length >= 1 && got[0].length <= 3 * 16000 + 1600, 'cut at 3 s');
});
t('RGBA -> packed RGB and fit to max edge', () => {
  assert.deepStrictEqual(Array.from(A.rgbFromRGBA(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 0]))), [1, 2, 3, 4, 5, 6]);
  assert.deepStrictEqual(A.fitSize(4000, 3000, 768), { w: 768, h: 576 });
  assert.deepStrictEqual(A.fitSize(300, 200, 768), { w: 300, h: 200 });
});
t('model registry (voice model + the pre-v3.5 scan model kept only for deletion): pinned, verified, sizes in MB', () => {
  for (const id of ['mirage', 'whistle']) {
    const m = A.MODELS[id];
    assert.ok(/^[0-9a-f]{40}$/.test(m.revision), id + ' revision pinned');
    assert.ok(/^[0-9a-f]{64}$/.test(m.sha256), id + ' sha256');
    assert.ok(m.size > 1e6 && m.url.includes(m.revision) && m.url.startsWith('https://huggingface.co/Cactus-Compute/'), id);
  }
  assert.strictEqual(A.RUNTIME.version, '4.0.0');
  assert.strictEqual(A.mb(A.MODELS.mirage.size + A.RUNTIME.wasmSize), '23');
  assert.strictEqual(A.mb(A.MODELS.whistle.size + A.RUNTIME.wasmSize), '18');
});

// ---------------------------------------------------------------- v3.5 Smart Scan engine (pure parts)
const produce = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/produce.json'), 'utf8'));
const labelsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/scan-labels.json'), 'utf8'));
const vocab = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/scan_vocab.json'), 'utf8'));
t('scan model + runtime pinned (revision, SHA-256, sizes) and the size the UI shows is <= ~90 MB', () => {
  const S = A.SCAN;
  assert.ok(/^[0-9a-f]{40}$/.test(S.model.revision) && /^[0-9a-f]{64}$/.test(S.model.sha256) && /^[0-9a-f]{64}$/.test(S.runtime.wasmSha256));
  assert.strictEqual(S.model.url, 'https://huggingface.co/' + S.model.repo + '/resolve/' + S.model.revision + '/' + S.model.file);
  assert.strictEqual(S.cache.indexOf('rasoi-'), -1, 'cache name survives app updates (sw.js deletes rasoi-* caches)');
  const wasm = path.join(ROOT, S.runtime.dir, S.runtime.wasm);
  assert.strictEqual(fs.statSync(wasm).size, S.runtime.wasmSize, 'vendored runtime size');
  assert.strictEqual(require('crypto').createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'), S.runtime.wasmSha256, 'vendored runtime checksum');
  for (const f of ['LICENSE', 'ThirdPartyNotices.txt', 'ort.webgpu.min.js', 'ort-wasm-simd-threaded.jsep.mjs']) assert.ok(fs.existsSync(path.join(ROOT, S.runtime.dir, f)), f);
  assert.ok(S.bytes < 90e6, A.mb(S.bytes) + ' MB');
  assert.strictEqual(A.mb(S.bytes), '86');
  assert.strictEqual(labelsJson.model.revision, S.model.revision, 'labels made with the same model revision');
});
t('scan labels cover every catalogue item exactly once, plus background things; vocabulary in step with produce.json', () => {
  const L = A.scanLabels(labelsJson);
  const keys = L.classes.filter(c => c.key).map(c => c.key);
  assert.deepStrictEqual(keys.slice().sort(), produce.items.map(i => i.key).sort());
  assert.ok(L.classes.filter(c => !c.key).length >= 20, 'background classes');
  assert.ok(L.classes.every(c => ['tick', 'chip', 'background'].includes(c.tier)));
  assert.deepStrictEqual(Object.keys(vocab.items).sort(), produce.items.map(i => i.key).sort());
  for (const k of ['potato', 'onion', 'tomato', 'cauliflower', 'bhindi', 'green chilli', 'spinach', 'paneer', 'egg']) assert.strictEqual(L.classes.find(c => c.key === k).tier, 'tick', k);
  for (const k of ['salt', 'turmeric', 'rice', 'milk']) assert.strictEqual(L.classes.find(c => c.key === k).tier, 'chip', k + ' is never pre-ticked');
  assert.ok(vocab.items.potato.names.some(n => /aloo/.test(n)) && vocab.items.onion.names.some(n => /pyaz/.test(n)), 'Hindi transliterations in the prompts');
  // unit vectors: each row's norm is 1 after decoding
  for (let i = 0; i < L.n; i += 17) { let s = 0; for (let j = 0; j < L.dim; j++) s += L.mat[i * L.dim + j] ** 2; assert.ok(Math.abs(Math.sqrt(s) - 1) < 1e-3); }
  // each vector is its own best match (no two classes collapsed into one)
  const self = L.classes.every((c, i) => { const pr = A.scanProbs(L.mat.subarray(i * L.dim, (i + 1) * L.dim), L); let top = 0; for (let j = 1; j < L.n; j++) if (pr[j] > pr[top]) top = j; return top === i; });
  assert.ok(self, 'every class is its own nearest');
});
t('scan views: whole photo + 2x2 + 3x3 overlapping squares inside the photo; tiny photos skip blurry crops', () => {
  const v = A.scanViews(768, 576);
  assert.strictEqual(v.length, 14);
  assert.deepStrictEqual(v.map(x => x.kind).join(','), 'full,' + 'g2,'.repeat(4) + 'g3,'.repeat(8) + 'g3');
  assert.ok(v.every(b => b.x >= 0 && b.y >= 0 && b.x + b.w <= 768 && b.y + b.h <= 576 && Math.abs(b.w - b.h) <= 1), 'squares inside');
  assert.deepStrictEqual(A.scanViews(204, 204).map(x => x.kind), ['full', 'g2', 'g2', 'g2', 'g2']);
  assert.strictEqual(A.scanViews(80, 60).length, 1);
});
t('scan pixels: RGBA -> CHW float, normalised with the model mean/std', () => {
  const px = new Uint8ClampedArray([255, 0, 128, 255, 0, 255, 0, 255, 10, 20, 30, 255, 255, 255, 255, 255]);
  const out = A.scanPixels(px, 2);
  assert.strictEqual(out.length, 12);
  assert.ok(Math.abs(out[0] - (1 - A.SCAN.mean[0]) / A.SCAN.std[0]) < 1e-6, 'R of pixel 0');
  assert.ok(Math.abs(out[4 + 1] - (1 - A.SCAN.mean[1]) / A.SCAN.std[1]) < 1e-6, 'G plane, pixel 1');
  assert.ok(Math.abs(out[8 + 2] - (30 / 255 - A.SCAN.mean[2]) / A.SCAN.std[2]) < 1e-6, 'B plane, pixel 2');
});
// Synthetic views: a probability vector that puts mass on given keys (or background), to pin the decision rules.
function fakeViews(L, spec) {
  return spec.map(([kind, mass]) => {
    const p = new Float32Array(L.n).fill(0);
    let rest = 1;
    for (const [k, m] of Object.entries(mass)) { const i = L.classes.findIndex(c => (c.key || c.name) === k); p[i] = m; rest -= m; }
    const spread = rest / L.n; for (let i = 0; i < L.n; i++) p[i] += spread;
    return { kind, probs: p };
  });
}
t('scan decision: sure items pre-ticked, unsure ones become at most 3 chips, background never shown, packets never ticked', () => {
  const L = A.scanLabels(labelsJson);
  const r = A.scanDecide(fakeViews(L, [['full', { potato: 0.4, onion: 0.3 }], ['g2', { onion: 0.7 }], ['g2', { potato: 0.8 }], ['g2', { 'a wire rack': 0.9 }], ['g2', { coconut: 0.2, beetroot: 0.18 }]]), L);
  assert.deepStrictEqual(r.ticked.map(x => x.key).sort(), ['onion', 'potato']);
  assert.ok(!r.ticked.some(x => x.key === 'coconut'), 'a 20% guess is never ticked');
  assert.ok(r.chips.length <= 3 && !r.chips.map(x => x.key).includes('coconut'), 'and not even suggested next to sure items (below the 30% chip bar)');
  const unsure = A.scanDecide(fakeViews(L, [['full', { coconut: 0.2, beetroot: 0.18, 'a wire rack': 0.5 }], ['g2', { 'a wire rack': 0.6 }]]), L);
  assert.strictEqual(unsure.ticked.length, 0, 'nothing sure');
  assert.deepStrictEqual(unsure.chips.map(x => x.key), ['coconut', 'beetroot'], 'when nothing is sure, weak guesses are offered as chips (never ticked)');
  assert.ok(![...r.ticked, ...r.chips, ...r.top].some(x => !x.key || /rack/.test(x.key)), 'no background labels');
  const salt = A.scanDecide(fakeViews(L, [['full', { salt: 0.9 }], ['g2', { salt: 0.9 }]]), L);
  assert.strictEqual(salt.ticked.length, 0); assert.deepStrictEqual(salt.chips.map(x => x.key), ['salt']);
  const none = A.scanDecide(fakeViews(L, [['full', { 'a plastic bag': 0.95 }]]), L);
  assert.strictEqual(none.ticked.length + none.chips.length, 0, 'nothing food-like: nothing shown');
  assert.ok(A.SCAN_CAL.maxChips === 3 && A.SCAN_CAL.tick >= 0.3, 'calibrated floor');
});
t('scan: the 3x3 crops are skipped only when the coarse views agree on one thing', () => {
  const L = A.scanLabels(labelsJson);
  assert.ok(A.scanCoarseEnough(fakeViews(L, [['full', { egg: 0.9 }], ['g2', { egg: 0.8 }], ['g2', { egg: 0.7 }]]), L));
  assert.ok(!A.scanCoarseEnough(fakeViews(L, [['full', { potato: 0.6 }], ['g2', { onion: 0.8 }]]), L));
  assert.ok(!A.scanCoarseEnough(fakeViews(L, [['full', { egg: 0.4 }], ['g2', { egg: 0.8 }]]), L), 'not sure enough');
});

console.log(`ai: ${passed} passed` + (process.exitCode ? ', FAILURES above' : ''));
