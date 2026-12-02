// Node tests for the v2 browser logic in assets/js/core.js: pantry matcher, planner store, plan -> list.
// Run: node tests/v2.test.js
'use strict';
const assert = require('assert');

// Minimal localStorage so the stores work under Node.
const mem = {};
global.localStorage = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = String(v); },
  removeItem: k => { delete mem[k]; },
  clear: () => { for (const k in mem) delete mem[k]; },
};
const C = require('../assets/js/core.js');

let passed = 0;
function t(name, fn) {
  try { localStorage.clear(); fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; }
}

// [id, name, qty, unit, search, key]
const recipes = [
  { id: 1, title: 'Paneer Butter Masala', slug: 'pbm', url: '/recipe/pbm', servings: 4, diet: 'veg', time: 45,
    ing: [[11, 'Paneer', 250, 'g', 'paneer', 'paneer'], [12, 'Tomatoes', 4, '', 'tomato', 'tomato'], [13, 'Butter', 3, 'tbsp', 'butter', 'butter'],
          [14, 'Salt', 1, 'tsp', 'salt', 'salt'], [15, 'Fresh cream', 0.25, 'cup', 'fresh cream', 'cream']] },
  { id: 2, title: 'Jeera Aloo', slug: 'ja', url: '/recipe/ja', servings: 2, diet: 'veg', time: 20,
    ing: [[21, 'Potatoes', 3, '', 'potato', 'potato'], [22, 'Cumin seeds', 1, 'tsp', 'jeera', 'cumin'], [23, 'Oil', 2, 'tbsp', 'oil', 'oil'], [24, 'Salt', null, '', 'salt', 'salt']] },
  { id: 3, title: 'Chicken Curry', slug: 'cc', url: '/recipe/cc', servings: 4, diet: 'non-veg', time: 60,
    ing: [[31, 'Chicken', 500, 'g', 'chicken', 'chicken'], [32, 'Tomatoes', 2, '', 'tomato', 'tomato'], [33, 'Onions', 2, '', 'onion', 'onion'], [34, 'Water', 1, 'cup', 'water', 'water']] },
];
const staples = ['salt', 'oil', 'water', 'cumin', 'turmeric'];

t('pantryMatch ranks by share of ingredients you have', () => {
  const m = C.pantryMatch(recipes, ['potato', 'tomato'], { basics: true, staples });
  assert.deepStrictEqual(m.map(x => x.recipe.id), [2, 3, 1]);
  assert.strictEqual(m[0].pct, 100, 'jeera aloo: potato + staples');
  assert.strictEqual(m[1].pct, 33, 'chicken curry: 1 of 3 (water ignored)');
  assert.strictEqual(m[2].pct, 25, 'pbm: 1 of 4 (salt is a staple)');
  assert.deepStrictEqual(m[1].missing.map(r => r[1]), ['Chicken', 'Onions']);
});
t('pantryMatch without basics counts staples as needed', () => {
  const m = C.pantryMatch(recipes, ['potato'], { basics: false, staples });
  assert.strictEqual(m[0].recipe.id, 2);
  assert.strictEqual(m[0].pct, 25, 'potato of potato, cumin, oil, salt');
  assert.ok(m[0].missing.some(r => r[1] === 'Salt'));
});
t('pantryMatch veg-only filter and no-match exclusion', () => {
  const m = C.pantryMatch(recipes, ['tomato'], { basics: true, staples, vegOnly: true });
  assert.deepStrictEqual(m.map(x => x.recipe.id), [1]);
  assert.deepStrictEqual(C.pantryMatch(recipes, ['saffron'], { basics: true, staples }), []);
  assert.deepStrictEqual(C.pantryMatch(recipes, [], {}), []);
});
t('pantryMatch counts a repeated key once', () => {
  const r = [{ id: 9, title: 'x', diet: 'veg', ing: [[1, 'Onion', 1, '', 'onion', 'onion'], [2, 'Shallots', 4, '', 'onion', 'onion'], [3, 'Tomato', 1, '', 'tomato', 'tomato']] }];
  const m = C.pantryMatch(r, ['onion'], {});
  assert.strictEqual(m[0].pct, 50);
  assert.strictEqual(m[0].missing.length, 1);
});
t('matchKey: exact, plural, Hindi and partial', () => {
  const counts = { onion: 40, 'green chilli': 30, 'red chilli powder': 35, paneer: 6, 'urad dal': 8, curd: 20 };
  const hi = { onion: 'प्याज़', curd: 'दही' };
  assert.strictEqual(C.matchKey('Onions', counts, hi), 'onion');
  assert.strictEqual(C.matchKey('  PANEER ', counts, hi), 'paneer');
  assert.strictEqual(C.matchKey('दही', counts, hi), 'curd');
  assert.strictEqual(C.matchKey('urad', counts, hi), 'urad dal');
  assert.strictEqual(C.matchKey('chilli', counts, hi), 'red chilli powder', 'partial picks the most used');
  assert.strictEqual(C.matchKey('<script>', counts, hi), null);
  assert.strictEqual(C.matchKey('', counts, hi), null);
});
t('Plan store: add, servings clamp, remove, count, bad input', () => {
  assert.strictEqual(C.Plan.count(), 0);
  assert.strictEqual(C.Plan.add(0, 'dinner', 1, 4), true);
  C.Plan.add(0, 'dinner', 2, 99);
  C.Plan.add(6, 'breakfast', 2, 0);
  assert.strictEqual(C.Plan.add(7, 'dinner', 1, 2), false, 'day out of range');
  assert.strictEqual(C.Plan.add(1, 'brunch', 1, 2), false, 'unknown meal');
  assert.strictEqual(C.Plan.count(), 3);
  assert.deepStrictEqual(C.Plan.slot(0, 'dinner'), [{ id: 1, servings: 4 }, { id: 2, servings: 50 }]);
  assert.deepStrictEqual(C.Plan.slot(6, 'breakfast'), [{ id: 2, servings: 1 }]);
  C.Plan.setServings(0, 'dinner', 1, 6);
  assert.strictEqual(C.Plan.slot(0, 'dinner')[1].servings, 6);
  C.Plan.remove(0, 'dinner', 0);
  assert.deepStrictEqual(C.Plan.slot(0, 'dinner'), [{ id: 2, servings: 6 }]);
  C.Plan.clear();
  assert.strictEqual(C.Plan.count(), 0);
});
t('Plan store survives corrupt storage', () => {
  localStorage.setItem('rasoi.plan.v1', '{not json');
  assert.strictEqual(C.Plan.count(), 0);
  localStorage.setItem('rasoi.plan.v1', JSON.stringify({ slots: null }));
  assert.strictEqual(C.Plan.add(2, 'lunch', 1, 2), true);
});
t('planToListItems scales per entry and merges the same recipe twice', () => {
  const byId = Object.fromEntries(recipes.map(r => [r.id, r]));
  const plan = { slots: { '0:dinner': [{ id: 1, servings: 8 }], '3:lunch': [{ id: 1, servings: 4 }, { id: 3, servings: 2 }], '4:lunch': [{ id: 999, servings: 2 }] } };
  const items = C.planToListItems(plan, byId);
  assert.ok(items.every(i => i.id.startsWith('p:')), 'planner ids are namespaced');
  assert.ok(!items.some(i => i.name === 'Water'), 'water is never shopped for');
  assert.strictEqual(new Set(items.map(i => i.id)).size, items.length, 'ids unique');
  const merged = C.mergeList(items);
  const paneer = merged.find(m => m.name === 'Paneer');
  assert.strictEqual(paneer.qty, 750, '500 g (8 servings) + 250 g (4 servings)');
  const tomatoes = merged.find(m => m.name === 'Tomatoes');
  assert.strictEqual(tomatoes.qty, 13, '8 + 4 for PBM + 1 for half a chicken curry');
  assert.deepStrictEqual(tomatoes.recipes, ['Paneer Butter Masala', 'Chicken Curry']);
  assert.strictEqual(items[0].recipeUrl, '/recipe/pbm');
});
t('List.replacePlan swaps planner items, keeps hand-picked ones', () => {
  C.List.upsert({ id: '5:1', recipeId: 5, recipeTitle: 'Dal', name: 'Toor dal', qty: 1, unit: 'cup' });
  C.List.replacePlan([{ id: 'p:0:dinner:0:11', recipeId: 1, recipeTitle: 'PBM', name: 'Paneer', qty: 250, unit: 'g' }]);
  C.List.replacePlan([{ id: 'p:1:lunch:0:21', recipeId: 2, recipeTitle: 'JA', name: 'Potatoes', qty: 3, unit: '' }]);
  const ids = C.List.items().map(i => i.id);
  assert.deepStrictEqual(ids, ['5:1', 'p:1:lunch:0:21']);
});

console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
