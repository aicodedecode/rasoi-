// Node tests for assets/js/core.js (pure logic shared by recipe, list and cook pages).
// Run: node tests/core.test.js
'use strict';
const assert = require('assert');
const C = require('../assets/js/core.js');

let passed = 0;
function t(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; }
}

// Must mirror includes/helpers.php so server and browser agree.
t('formatQty fractions', () => {
  assert.strictEqual(C.formatQty(null), '');
  assert.strictEqual(C.formatQty(0.5), '½');
  assert.strictEqual(C.formatQty(0.33), '⅓');
  assert.strictEqual(C.formatQty(1.5), '1½');
  assert.strictEqual(C.formatQty(2), '2');
  assert.strictEqual(C.formatQty(2.2), '2¼');
  assert.strictEqual(C.formatQty(250), '250');
});
t('scaleQty rounding', () => {
  assert.strictEqual(C.scaleQty(null, 4, 8), null);
  assert.strictEqual(C.scaleQty(1, 4, 2), 0.5);
  assert.strictEqual(C.scaleQty(250, 4, 6), 375);
  assert.strictEqual(C.scaleQty(11, 4, 6), 17);
  assert.strictEqual(C.scaleQty(0.25, 4, 1), 0.25);
});
t('unitLabel plural', () => {
  assert.strictEqual(C.unitLabel('cup', 2), 'cups');
  assert.strictEqual(C.unitLabel('cup', 1), 'cup');
  assert.strictEqual(C.unitLabel('g', 500), 'g');
});
t('storeLinks encode', () => {
  const l = C.storeLinks('toor dal & ghee');
  assert.strictEqual(l.length, 5);
  const by = Object.fromEntries(l.map(x => [x.id, x.url]));
  assert.strictEqual(by.amazon, 'https://www.amazon.in/s?k=toor+dal+%26+ghee');
  assert.strictEqual(by.bigbasket, 'https://www.bigbasket.com/ps/?q=toor+dal+%26+ghee');
  assert.strictEqual(by.blinkit, 'https://blinkit.com/s/?q=toor+dal+%26+ghee');
  assert.strictEqual(by.zepto, 'https://www.zepto.com/search?query=toor+dal+%26+ghee');
  assert.strictEqual(by.jiomart, 'https://www.jiomart.com/search/toor%20dal%20%26%20ghee');
});
t('mergeList sums same name+unit across recipes', () => {
  const items = [
    { id: '1:1', recipeTitle: 'Chole', name: 'Onions', qty: 2, unit: '', search: 'onion' },
    { id: '2:5', recipeTitle: 'Rajma Masala', name: 'onions ', qty: 1.5, unit: '', search: 'onion' },
    { id: '2:6', recipeTitle: 'Rajma Masala', name: 'Cumin seeds', qty: 1, unit: 'tsp', search: 'jeera' },
    { id: '1:9', recipeTitle: 'Chole', name: 'Cumin seeds', qty: 1, unit: 'tbsp', search: 'jeera' },
    { id: '3:1', recipeTitle: 'Dal', name: 'Salt', qty: null, unit: '', search: 'Salt' },
    { id: '1:2', recipeTitle: 'Chole', name: 'Salt', qty: null, unit: '', search: 'Salt' },
  ];
  const m = C.mergeList(items);
  const onion = m.find(x => x.name.toLowerCase() === 'onions');
  assert.strictEqual(onion.qty, 3.5);
  assert.deepStrictEqual(onion.recipes, ['Chole', 'Rajma Masala']);
  assert.deepStrictEqual(onion.ids, ['1:1', '2:5']);
  // B6: tsp + tbsp of the same thing now merge (was: 'different units stay separate')
  const cumin = m.filter(x => x.name === 'Cumin seeds');
  assert.strictEqual(cumin.length, 1, 'tsp + tbsp merge');
  assert.strictEqual(C.qtyText(cumin[0].qty, cumin[0].unit), '1⅓ tbsp');
  const salt = m.find(x => x.name === 'Salt');
  assert.strictEqual(salt.qty, null);
  assert.strictEqual(salt.recipes.length, 2);
});
t('mergeList keeps qty when one entry is "to taste"', () => {
  const m = C.mergeList([
    { id: 'a', recipeTitle: 'A', name: 'Ghee', qty: 2, unit: 'tbsp' },
    { id: 'b', recipeTitle: 'B', name: 'Ghee', qty: null, unit: 'tbsp' },
  ]);
  assert.strictEqual(m[0].qty, 2);
  assert.strictEqual(m[0].plusExtra, true);
});
t('listText for WhatsApp', () => {
  const m = C.mergeList([
    { id: 'a', recipeTitle: 'Chole', name: 'Onions', qty: 2, unit: '' },
    { id: 'b', recipeTitle: 'Chole', name: 'Basmati rice', qty: 1.5, unit: 'cup' },
  ]);
  const txt = C.listText(m, 'Rasoi');
  assert.ok(txt.startsWith('Shopping list'), txt);
  assert.ok(txt.includes('• 1½ cups Basmati rice'), txt);
  assert.ok(txt.includes('• 2 Onions'), txt);
  assert.ok(C.whatsappUrl('a b&c') === 'https://wa.me/?text=a%20b%26c');
});

// ---- B6: merge on the ingredient key, converting tsp / tbsp / cup and g / kg, ml / l
t('mergeList merges by key and converts spoon units', () => {
  const m = C.mergeList([
    { id: 'a', recipeTitle: 'Butter Chicken', name: 'Kasuri methi', key: 'kasuri methi', qty: 1, unit: 'tbsp' },
    { id: 'b', recipeTitle: 'Dal Makhani', name: 'Kasuri methi (dried fenugreek)', key: 'kasuri methi', qty: 1, unit: 'tsp' },
    { id: 'c', recipeTitle: 'Butter Chicken', name: 'Sugar', key: 'sugar', qty: 1, unit: 'tsp' },
    { id: 'd', recipeTitle: 'Rasgulla', name: 'Sugar', key: 'sugar', qty: 1, unit: 'cup' },
    { id: 'e', recipeTitle: 'Butter Chicken', name: 'Tomatoes', key: 'tomato', qty: 4, unit: '' },
    { id: 'f', recipeTitle: 'Dal Makhani', name: 'Tomato purée', key: 'tomato', qty: 1, unit: 'cup' },
    { id: 'g', recipeTitle: 'A', name: 'Paneer', key: 'paneer', qty: 750, unit: 'g' },
    { id: 'h', recipeTitle: 'B', name: 'Paneer', key: 'paneer', qty: 0.5, unit: 'kg' },
    { id: 'i', recipeTitle: 'A', name: 'Ghee', key: 'ghee', qty: 2, unit: 'tbsp' },
    { id: 'j', recipeTitle: 'B', name: 'Ghee', key: 'ghee', qty: 2, unit: 'tbsp' },
  ]);
  const txt = n => m.filter(x => x.name.indexOf(n) === 0).map(x => C.qtyText(x.qty, x.unit));
  assert.deepStrictEqual(txt('Kasuri methi'), ['1⅓ tbsp']);
  assert.deepStrictEqual(txt('Sugar'), ['1 cup']);
  assert.deepStrictEqual(txt('Tomato'), ['4', '1 cup'], 'counted tomatoes and cups of purée stay separate lines');
  assert.deepStrictEqual(txt('Paneer'), ['1¼ kg']);
  assert.deepStrictEqual(txt('Ghee'), ['4 tbsp'], 'same unit is kept, not turned into ¼ cup');
});
// ---- B7: Add all skips water and to-taste basics
t('shoppable skips water, ice and to-taste basics', () => {
  assert.strictEqual(C.shoppable({ key: 'water', qty: 4, unit: 'cup' }), false);
  assert.strictEqual(C.shoppable({ key: 'salt', qty: null, unit: '', staple: true }), false);
  assert.strictEqual(C.shoppable({ key: 'salt', qty: 1, unit: 'tsp', staple: true }), true);
  assert.strictEqual(C.shoppable({ key: 'paneer', qty: null, unit: '' }), true);
});
// ---- B5: a tick only covers the amount that was ticked
t('isGot: tick resets when the quantity goes up', () => {
  const m = { key: 'salt|vol', qty: 2.5, unit: 'tsp' };
  const got = {};
  got[m.key] = C.gotValue(m);
  assert.strictEqual(C.isGot(m, got), true);
  assert.strictEqual(C.isGot({ key: 'salt|vol', qty: 4, unit: 'tsp' }, got), false, 'more salt needed now');
  assert.strictEqual(C.isGot({ key: 'salt|vol', qty: 2, unit: 'tsp' }, got), true, 'less is still covered');
  assert.strictEqual(C.isGot({ key: 'x', qty: 3, unit: '' }, { x: 1 }), true, 'legacy tick kept');
});
// ---- B8: recipes on the list, servings summed over planner meals
t('listRecipes sums servings across planner meals and manual adds', () => {
  const r = C.listRecipes([
    { id: 'p:0:dinner:0:1', recipeId: 5, recipeTitle: 'Butter Chicken', servings: 6, entry: '0:dinner:0' },
    { id: 'p:0:dinner:0:2', recipeId: 5, recipeTitle: 'Butter Chicken', servings: 6, entry: '0:dinner:0' },
    { id: 'p:2:lunch:0:1', recipeId: 5, recipeTitle: 'Butter Chicken', servings: 4, entry: '2:lunch:0' },
    { id: '9:1', recipeId: 9, recipeTitle: 'Chole', servings: 4 },
  ]);
  assert.deepStrictEqual(r.map(x => [x.title, x.servings, x.meals]), [['Butter Chicken', 10, 2], ['Chole', 4, 1]]);
});

// B14 (same cases as tests/features.php; synonyms come from the page data, here from the PHP export)
const SC = require('./fixtures/search-cases.json');
const SYN = JSON.parse(require('child_process').execFileSync('php', ['-r', 'require "includes/helpers.php"; echo json_encode(search_synonyms());'], { cwd: require('path').join(__dirname, '..') }).toString());
SC.cases.forEach(([q, text, want]) => t(`searchMatch '${q}' in ${text.split('\n')[0]}`, () => assert.strictEqual(C.searchMatch(q, text, SYN), want)));

// B1/B17/B18 (same cases as tests/unit.php)
const QC = require('./fixtures/qty-cases.json');
t('formatQty(0) is not a quarter', () => assert.strictEqual(C.formatQty(0), '0'));
t('scaleQty at the same servings is exact', () => assert.strictEqual(C.scaleQty(0.33, 4, 4), 0.33));
QC.scale.forEach(([q, u, name, from, to, want]) => t(`scaleIngredient ${q} ${u} ${name} ${from}->${to}`, () => {
  const s = C.scaleIngredient(q, u, name, from, to);
  assert.strictEqual(C.qtyText(s.qty, s.unit), want);
}));
QC.text.forEach(([text, from, to, want]) => t(`scaleText ${from}->${to}: ${text}`, () => assert.strictEqual(C.scaleText(text, from, to), want)));


// Ranking, intents, "did you mean", autocomplete: the same hand-made cases as tests/features.php ...
const RC = require('./fixtures/search-rank-cases.json');
RC.order.forEach(c => t(`rank '${c.q}': ${c.why}`, () => {
  const items = [];
  c.rows.forEach((row, pos) => { const s = C.searchScore(c.q, row, SYN); if (s > 0) items.push([s, pos, pos]); });
  assert.deepStrictEqual(C.searchRank(items), c.want);
}));
const RULES = JSON.parse(require('child_process').execFileSync('php', ['-r', 'require "includes/helpers.php"; echo json_encode(search_intent_rules(), JSON_UNESCAPED_UNICODE);'], { cwd: require('path').join(__dirname, '..') }).toString());
RC.intents.forEach(([q, cur, want]) => t(`intents '${q}'`, () => { const g = C.searchIntents(q, cur, RULES); assert.deepStrictEqual({ q: g.q, f: g.f }, want); }));
RC.dym.forEach(([q, want]) => t(`did you mean '${q}'`, () => assert.strictEqual(C.searchDidYouMean(q, RC.dym_vocab, SYN), want)));
RC.suggest.forEach(([q, want]) => t(`suggest '${q}'`, () => assert.deepStrictEqual(C.searchSuggest(q, RC.suggest_entries, 6, SYN).map(e => e[0]), want)));
t('highlight marks whole words, prefixes, synonyms and typos', () => {
  assert.deepStrictEqual(C.searchHighlight('paneer', 'Paneer Butter Masala', SYN), [[0, 6]]);
  assert.deepStrictEqual(C.searchHighlight('butt', 'Paneer Butter Masala', SYN), [[7, 13]]);
  assert.deepStrictEqual(C.searchHighlight('alu', 'Aloo Gobi', SYN), [[0, 4]]);
  assert.deepStrictEqual(C.searchHighlight('biriyani', 'Hyderabadi Chicken Dum Biryani', SYN), [[23, 30]]);
  assert.deepStrictEqual(C.searchHighlight('', 'Aloo Gobi', SYN), []);
});
// ... and result-for-result parity with the PHP engine over every recipe (tests/search_dump.php)
{
  const D = JSON.parse(require('child_process').execFileSync('php', [require('path').join(__dirname, 'search_dump.php')], { maxBuffer: 64 << 20 }).toString());
  const fields = D.rows.map(r => r[1]);
  Object.keys(D.rank).forEach(q => t(`parity rank '${q}' (${D.rank[q].length} hits)`, () => {
    const items = [];
    D.rows.forEach(([id, f], pos) => { const s = C.searchScore(q, f, D.syn); if (s > 0) items.push([s, pos, [id, s]]); });
    assert.deepStrictEqual(C.searchRank(items), D.rank[q]);
  }));
  Object.keys(D.intents).forEach(q => t(`parity intents '${q}'`, () => assert.deepStrictEqual(C.searchIntents(q, {}, D.rules), D.intents[q])));
  const vocab = C.searchVocab(fields);
  t('parity vocabulary', () => assert.deepStrictEqual(vocab, D.vocab));
  Object.keys(D.dym).forEach(q => t(`parity did you mean '${q}' -> ${D.dym[q]}`, () => assert.strictEqual(C.searchDidYouMean(q, vocab, D.syn), D.dym[q])));
  const entries = C.searchEntries(fields);
  t('parity autocomplete entries', () => assert.strictEqual(entries.length, D.entries_n));
  Object.keys(D.suggest).forEach(q => t(`parity suggest '${q}'`, () => assert.deepStrictEqual(C.searchSuggest(q, entries, 6, D.syn), D.suggest[q])));
  t('ranking: the dish named in the query comes first', () => {
    const top = q => { const items = []; D.rows.forEach(([id, f], pos) => { const s = C.searchScore(q, f, D.syn); if (s > 0) items.push([s, pos, f[0]]); }); return C.searchRank(items)[0]; };
    assert.match(top('butter chicken'), /^Butter Chicken/);
    assert.match(top('chicken butter'), /^Butter Chicken/);
    assert.match(top('masala dosa'), /^Masala Dosa/);
    assert.match(top('chiken'), /Chicken/);
    assert.match(top('nachni'), /Ragi/);
    assert.match(top('lady finger'), /Bhindi/);
  });
}

console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
