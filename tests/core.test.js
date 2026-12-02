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
  assert.strictEqual(m.filter(x => x.name === 'Cumin seeds').length, 2, 'different units stay separate');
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

// B1/B17/B18 (same cases as tests/unit.php)
const QC = require('./fixtures/qty-cases.json');
t('formatQty(0) is not a quarter', () => assert.strictEqual(C.formatQty(0), '0'));
t('scaleQty at the same servings is exact', () => assert.strictEqual(C.scaleQty(0.33, 4, 4), 0.33));
QC.scale.forEach(([q, u, name, from, to, want]) => t(`scaleIngredient ${q} ${u} ${name} ${from}->${to}`, () => {
  const s = C.scaleIngredient(q, u, name, from, to);
  assert.strictEqual(C.qtyText(s.qty, s.unit), want);
}));
QC.text.forEach(([text, from, to, want]) => t(`scaleText ${from}->${to}: ${text}`, () => assert.strictEqual(C.scaleText(text, from, to), want)));

console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
