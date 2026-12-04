// v3.4 pure logic: Rasoi.Store / Profile / avoidHits / dietFits (assets/js/core.js), kitchen places, use-by, use soon,
// history + undo, bulk, backup with profile (assets/js/kitchen.js), the produce catalogue and popularity data.
//   node tests/v34.test.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const mem = {}; global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const C = require('../assets/js/core.js'), K = require('../assets/js/kitchen.js');
let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { process.exitCode = 1; console.error('FAIL:', name, '\n ', e.message); } };

t('Store: get/set/remove through the adapter, listeners hear changes', () => {
  const seen = []; C.Store.on((k) => seen.push(k));
  C.Store.set('rasoi.x', { a: 1 }); assert.deepStrictEqual(C.Store.get('rasoi.x'), { a: 1 });
  C.Store.remove('rasoi.x'); assert.strictEqual(C.Store.get('rasoi.x', 'fb'), 'fb');
  assert.deepStrictEqual(seen.slice(-2), ['rasoi.x', 'rasoi.x']);
  const backing = {}; C.Store.use({ get: k => backing[k] || null, set: (k, v) => { backing[k] = v; }, remove: k => { delete backing[k]; } });
  C.Store.set('rasoi.y', [1]); assert.strictEqual(backing['rasoi.y'], '[1]');
  C.Store.use({ get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v), remove: k => localStorage.removeItem(k) });
});
t('Profile.clean: strips markup and control chars, clamps numbers, drops unknown values', () => {
  const p = C.Profile.clean({ name: ' <script>Asha\u0007 ', servings: 99, diet: 'paleo', avoid: ['Dairy', 'dairy', '  Baingan '], spice: 7, goals: ['high-protein', 'x'], weight: 300, region: 'South', units: 'bad' });
  assert.strictEqual(p.name, 'scriptAsha'); assert.strictEqual(p.servings, 20); assert.strictEqual(p.diet, 'any');
  assert.deepStrictEqual(p.avoid, ['dairy', 'baingan']); assert.strictEqual(p.spice, null); assert.deepStrictEqual(p.goals, ['high-protein']);
  assert.strictEqual(p.weight, null); assert.strictEqual(p.region, 'South'); assert.strictEqual(p.units, 'auto');
});
t('Profile save/get/isSet/clear', () => {
  assert.strictEqual(C.Profile.isSet(), false);
  C.Profile.save({ diet: 'veg', servings: 3 }); assert.strictEqual(C.Profile.get().diet, 'veg'); assert.ok(C.Profile.isSet());
  C.Profile.clear(); assert.strictEqual(C.Profile.isSet(), false);
});
t('avoidHits: groups and custom words, word starts only', () => {
  assert.deepStrictEqual(C.avoidHits(['Paneer', 'Butter', 'Cashews'], ['dairy', 'nuts', 'peanut']), ['dairy', 'nuts']);
  assert.deepStrictEqual(C.avoidHits(['Peanuts, roasted'], ['peanut']), ['peanut']);
  assert.deepStrictEqual(C.avoidHits(['Brinjal (baingan)'], ['baingan']), ['baingan']);
  assert.deepStrictEqual(C.avoidHits(['Tilapia? no: Potato'], ['egg']), []);
  assert.deepStrictEqual(C.avoidHits(['Atta (whole-wheat flour)'], ['gluten']), ['gluten']);
});
t('dietFits: veg, egg, jain, vegan, non-veg', () => {
  assert.ok(C.dietFits({ diet: 'veg', tags: [] }, ['Potato'], 'veg'));
  assert.ok(!C.dietFits({ diet: 'non-veg', tags: [] }, ['Eggs'], 'veg'));
  assert.ok(C.dietFits({ diet: 'non-veg', tags: [] }, ['Eggs', 'Onion'], 'egg'));
  assert.ok(!C.dietFits({ diet: 'non-veg', tags: [] }, ['Chicken', 'Eggs'], 'egg'));
  assert.ok(C.dietFits({ diet: 'veg', tags: ['jain'] }, [], 'jain') && !C.dietFits({ diet: 'veg', tags: [] }, [], 'jain'));
  assert.ok(C.dietFits({ diet: 'non-veg', tags: [] }, ['Mutton'], 'nonveg'));
});
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
t('kitchen: place + use-by kept, merging keeps the earlier date', () => {
  const s = K.createStore(K.memStorage());
  s.add([{ key: 'tomato', qty: 4, unit: 'pcs', loc: 'fridge', expires: day(5) }], {});
  s.add([{ key: 'tomato', qty: 2, unit: 'pcs', loc: 'pantry', expires: day(9) }], {});
  const it = s.items()[0];
  assert.strictEqual(it.qty, 6); assert.strictEqual(it.loc, 'fridge'); assert.strictEqual(it.expires, day(5));
  assert.strictEqual(K.cleanItem({ key: 'x', loc: 'garage', expires: 'soon' }).loc, undefined);
});
t('kitchen: daysLeft and useSoon (empty items are not "use soon")', () => {
  const items = [{ key: 'a', qty: 1, expires: day(1) }, { key: 'b', qty: 1, expires: day(-2) }, { key: 'c', qty: 0, expires: day(0) }, { key: 'd', qty: 1, expires: day(10) }, { key: 'e', qty: 1 }];
  assert.strictEqual(K.daysLeft(items[0]), 1); assert.strictEqual(K.daysLeft(items[4]), null);
  assert.deepStrictEqual(K.useSoon(items).map(x => x.key), ['b', 'a']);
});
t('kitchen: recipesFor ranks by items used, then popularity', () => {
  const rs = [{ id: 1, pop: 50, ing: [[1, 'Spinach', 1, '', '', 'spinach']] }, { id: 2, pop: 90, ing: [[1, 'Spinach', 1, '', '', 'spinach']] }, { id: 3, pop: 10, ing: [[1, '', 1, '', '', 'spinach'], [2, '', 1, '', '', 'paneer']] }];
  assert.deepStrictEqual(K.recipesFor(['spinach', 'paneer'], rs).map(x => x.r.id), [3, 2, 1]);
});
t('kitchen: history log + undo last change; +/- edits within a minute are one entry', () => {
  const s = K.createStore(K.memStorage());
  s.add([{ key: 'onion', qty: 1, unit: 'kg' }], {});
  const id = s.items()[0].id;
  s.update(id, { qty: 0.75 }); s.update(id, { qty: 0.5 });
  assert.deepStrictEqual(s.events().map(e => e.kind), ['edit', 'add']);
  s.undoLast(); assert.strictEqual(s.items()[0].qty, 1);
  assert.strictEqual(s.events()[0].kind, 'undo');
  assert.strictEqual(s.undoLast(), null, 'an undo is not undone again');
});
t('kitchen: bulk move / used up / delete are one history entry each', () => {
  const s = K.createStore(K.memStorage());
  s.add([{ key: 'a', qty: 1, unit: 'kg' }, { key: 'b', qty: 1, unit: 'kg' }, { key: 'c', qty: 1, unit: 'kg' }], {});
  const ids = s.items().slice(0, 2).map(x => x.id);
  assert.strictEqual(s.bulk(ids, { loc: 'freezer' }), 2);
  assert.strictEqual(s.items().filter(x => x.loc === 'freezer').length, 2);
  s.bulk(ids, 'delete'); assert.strictEqual(s.count(), 1);
  s.undoLast(); assert.strictEqual(s.count(), 3);
});
t('kitchen: backup v2 carries the profile; import cleans it', () => {
  C.Profile.save({ name: 'Ravi', diet: 'egg' });
  const s = K.createStore(K.memStorage());
  const j = JSON.parse(K.exportJson(s));
  assert.strictEqual(j.version, 2); assert.strictEqual(j.profile.name, 'Ravi');
  const b = K.parseBackup(JSON.stringify({ items: [], profile: { name: '<i>x', diet: 'bogus' } }));
  assert.strictEqual(b.profile.name, 'ix'); assert.strictEqual(b.profile.diet, 'any');
  C.Profile.clear();
});
const produce = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'produce.json'), 'utf8'));
t('produce catalogue: 80+ items in 6 groups, Hindi names, sensible defaults, shelf life where kept', () => {
  assert.ok(produce.items.length >= 80);
  assert.deepStrictEqual(produce.groups.map(g => g.id), ['sabzi', 'fruit', 'dairy', 'grains', 'masale', 'meat']);
  const keys = new Set();
  produce.items.forEach(it => {
    assert.ok(!keys.has(it.key), 'duplicate ' + it.key); keys.add(it.key);
    assert.ok(/[\u0900-\u097F]/.test(it.hi), it.key + ' has a Hindi name');
    assert.ok(produce.groups.some(g => g.id === it.group), it.key);
    assert.ok(K.STORE_UNITS.includes(it.unit) && it.qty > 0, it.key + ' default amount');
    assert.ok(['fridge', 'freezer', 'pantry'].includes(it.loc) && it.shelf[it.loc] > 0, it.key + ' shelf life where it is kept');
    assert.ok(it.icon && it.icon.length <= 4, it.key + ' icon');
  });
  const tomato = produce.items.find(x => x.key === 'tomato'), onion = produce.items.find(x => x.key === 'onion');
  assert.strictEqual(tomato.qty + tomato.unit, '4pcs'); assert.strictEqual(onion.qty + onion.unit, '1kg');
});
const recipes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'recipes.json'), 'utf8')).recipes;
const pop = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'popularity.json'), 'utf8'));
t('popularity: every recipe has a 0-100 score; the everyday classics lead', () => {
  recipes.forEach(r => assert.ok(Number.isInteger(pop.scores[r.slug]) && pop.scores[r.slug] >= 0 && pop.scores[r.slug] <= 100, r.slug));
  const top = Object.entries(pop.scores).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  ['butter-chicken', 'paneer-butter-masala', 'dal-makhani', 'masala-dosa', 'chole', 'rajma-masala', 'aloo-paratha', 'idli'].forEach(s => assert.ok(top.includes(s), s));
  assert.ok(pop.scores['butter-chicken'] > pop.scores['dohneiiong']);
});
console.log('v34: ' + passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
