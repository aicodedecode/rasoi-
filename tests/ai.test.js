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
t('model registry: pinned, verified, sizes in MB for the button', () => {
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

console.log(`ai: ${passed} passed` + (process.exitCode ? ', FAILURES above' : ''));
