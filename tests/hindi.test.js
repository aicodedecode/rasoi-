// v3.6 Hindi recipe content + recipe video data (no browser).
//   node tests/hindi.test.js
// 1. tools/check_hindi.py: every recipe has complete Hindi (title, description, tips, substitutions, advance prep,
//    cuisine, every ingredient name + note, every step), same ingredient/step counts, same numbers in each step.
// 2. Hindi amounts: unit words and step scaling in core.js, and PHP scale_text() / unit_label_hi() give the same text.
// 3. Search folding treats प्याज़ = प्याज and आँच = आंच (JS and PHP).
// 4. tools/videos.json: valid ids, languages, channel/title, verified_at, Hindi listed first; coverage printed.
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const R = require(path.join(ROOT, 'assets/js/core.js'));
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };

// ---------------------------------------------------------------- 1. completeness + parity
const recipes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/recipes.json'), 'utf8')).recipes;
let chk;
try { chk = JSON.parse(execFileSync('python3', [path.join(ROOT, 'tools/check_hindi.py'), '--json'], { encoding: 'utf8' })); }
catch (e) { chk = JSON.parse(e.stdout || '{"errors":["check_hindi.py failed"],"counts":{}}'); }
ok('H every recipe has Hindi (' + recipes.length + ')', chk.counts.recipes === recipes.length, chk.counts);
ok('H no completeness / parity problems', chk.errors.length === 0, chk.errors.slice(0, 10));
const hi = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/recipes_hi.json'), 'utf8')).recipes;
const steps = recipes.reduce((n, r) => n + r.steps.length, 0), ings = recipes.reduce((n, r) => n + r.ingredients.length, 0);
ok('H step count matches (' + steps + ')', chk.counts.steps === steps, chk.counts.steps);
ok('H ingredient count matches (' + ings + ')', chk.counts.ingredients === ings, chk.counts.ingredients);
// no English words left in the Hindi steps beyond known loanwords / brand names (a draft line that was never translated)
const latinHeavy = [];
for (const r of recipes) hi[r.slug].steps.forEach((s, i) => { const lat = (s.match(/[A-Za-z]{3,}/g) || []).length, dev = (s.match(/[\u0900-\u097F]+/g) || []).length; if (lat > dev) latinHeavy.push(r.slug + '#' + i); });
ok('H no step is mostly English', latinHeavy.length === 0, latinHeavy.slice(0, 10));
// vegan is वीगन, never शाकाहारी (vegetarian)
const veganBad = [];
for (const r of recipes) for (const k of ['description', 'serving_tips', 'substitutions']) {
  (r[k] || '').split('\n').forEach((line, i) => { const h = (hi[r.slug][k] || '').split('\n')[i] || ''; if (/\bvegan\b/i.test(line) && !/वीगन/.test(h)) veganBad.push(r.slug + '.' + k); });
}
ok('H "vegan" is translated as वीगन', veganBad.length === 0, veganBad);
ok('H Hindi title kept from the recipe data', recipes.every(r => hi[r.slug].title === r.title_hi));

// ---------------------------------------------------------------- 2. Hindi amounts (JS + PHP parity)
ok('U tsp → छोटा चम्मच, 2 tbsp → 2 बड़े चम्मच', R.qtyTextHi(1, 'tsp') === '1 छोटा चम्मच' && R.qtyTextHi(2, 'tbsp') === '2 बड़े चम्मच', [R.qtyTextHi(1, 'tsp'), R.qtyTextHi(2, 'tbsp')]);
ok('U ½ cup → ½ कप, no amount → स्वाद अनुसार', R.qtyTextHi(0.5, 'cup') === '½ कप' && R.qtyTextHi(null, '') === 'स्वाद अनुसार');
ok('U 3 cloves → 3 कलियाँ, 1 sprig → 1 डंठल', R.qtyTextHi(3, 'cloves') === '3 कलियाँ' && R.qtyTextHi(1, 'sprig') === '1 डंठल');
const cases = [
  ['1 छोटा चम्मच नमक और ½ कप पानी डालें। 5 मिनट पकाएँ।', 4, 8, '2 छोटे चम्मच नमक और 1 कप पानी डालें। 5 मिनट पकाएँ।'],
  ['2 बड़े चम्मच तेल गरम करें।', 4, 2, '1 बड़ा चम्मच तेल गरम करें।'],
  ['2-3 बड़े चम्मच पानी, 250 ग्राम पनीर, 4 सीटी', 2, 4, '4-6 बड़े चम्मच पानी, 500 ग्राम पनीर, 4 सीटी'],
  ['½ tsp salt and 1 cup water', 4, 8, '1 tsp salt and 2 cups water'],
];
for (const [src, from, to, want] of cases) ok('S scaleText "' + src.slice(0, 24) + '…" ×' + (to / from), R.scaleText(src, from, to) === want, R.scaleText(src, from, to));
let php = null;
try {
  php = JSON.parse(execFileSync('php', ['-r', `require "${ROOT}/includes/helpers.php"; require "${ROOT}/includes/i18n.php";
    $c = json_decode(stream_get_contents(STDIN), true); $o = [];
    foreach ($c as $x) { $o[] = scale_text($x[0], $x[1], $x[2]); }
    $o[] = qty_text_hi(2.0, 'tbsp'); $o[] = qty_text_hi(null, ''); $o[] = search_fold('प्याज़ की आँच');
    echo json_encode($o, JSON_UNESCAPED_UNICODE);`], { input: JSON.stringify(cases), encoding: 'utf8' }));
} catch (e) { php = null; }
if (php) {
  cases.forEach(([src, from, to], i) => ok('S PHP scale_text = JS scaleText (' + i + ')', php[i] === R.scaleText(src, from, to), [php[i], R.scaleText(src, from, to)]));
  ok('U PHP qty_text_hi = JS qtyTextHi', php[cases.length] === R.qtyTextHi(2, 'tbsp') && php[cases.length + 1] === R.qtyTextHi(null, ''));
  ok('F PHP search_fold = JS searchFold for Hindi', php[cases.length + 2] === R.searchFold('प्याज़ की आँच'), [php[cases.length + 2], R.searchFold('प्याज़ की आँच')]);
} else console.log('  (php not found: PHP parity checks skipped)');

// ---------------------------------------------------------------- 3. Hindi search folding
ok('F प्याज़ folds to प्याज', R.searchFold('प्याज़') === R.searchFold('प्याज'));
ok('F आँच folds to आंच', R.searchFold('आँच') === R.searchFold('आंच'));

// ---------------------------------------------------------------- 4. videos.json
const vids = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/videos.json'), 'utf8')).videos;
const slugs = new Set(recipes.map(r => r.slug));
ok('V an entry for every recipe', recipes.every(r => Array.isArray(vids[r.slug])), recipes.filter(r => !Array.isArray(vids[r.slug])).map(r => r.slug));
ok('V no entries for unknown recipes', Object.keys(vids).every(s => slugs.has(s)));
const bad = [], order = [];
let nHi = 0, nEn = 0, nNone = 0, nOther = 0;
for (const [s, list] of Object.entries(vids)) {
  const langs = list.map(v => v.lang);
  if (langs.includes('hi')) nHi++; if (langs.includes('en')) nEn++; if (!list.length) nNone++; if (list.length && !langs.includes('hi') && !langs.includes('en')) nOther++;
  if (langs.includes('hi') && langs[0] !== 'hi') order.push(s);
  const seen = new Set();
  for (const v of list) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(v.id) || seen.has(v.id) || !v.channel || !v.title || !/^\d{4}-\d{2}-\d{2}$/.test(v.verified_at || '') || !/^(hi|en|bn|ta|te|mr|gu|kn|or|ml)$/.test(v.lang) || !(v.secs >= 60)) bad.push(s + ':' + v.id);
    seen.add(v.id);
  }
}
ok('V every video has an 11-character id, language, channel, title, length ≥ 60 s and a verified date', bad.length === 0, bad.slice(0, 10));
ok('V Hindi video listed first', order.length === 0, order.slice(0, 10));
ok('V at least 80% of recipes have a Hindi or English video', (recipes.length - nNone - nOther) / recipes.length >= 0.8, { nHi, nEn, nNone, nOther });
console.log(`  videos: ${nHi} with Hindi, ${nEn} with English, ${nOther} regional only, ${nNone} none (of ${recipes.length})`);
console.log(`  Hindi: ${chk.counts.recipes} recipes, ${chk.counts.steps} steps, ${chk.counts.ingredients} ingredients, ${chk.counts.notes} notes, ${chk.counts.fields} text fields`);

console.log(`hindi: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
