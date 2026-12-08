// v3.7.0 planner logic (assets/js/core.js + assets/js/kitchen.js): week roll-over and "copy last week", locks,
// the dish picker's search, "Fill my week" (diet, no repeats, regions, Kitchen, use-soon items) and the
// week -> shopping list with what the Kitchen already has taken off.
//   php tools/build_static.php && node tests/v370.test.js        (uses static/api/recipes.json)
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs');
const mem = {};
global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const C = require('../assets/js/core.js');
const K = require('../assets/js/kitchen.js');
const API = path.join(__dirname, '..', 'static', 'api', 'recipes.json');
if (!fs.existsSync(API)) { console.error('No static/api/recipes.json: run php tools/build_static.php first'); process.exit(2); }
const DATA = JSON.parse(fs.readFileSync(API, 'utf8')), RECIPES = DATA.recipes, BY = {};
RECIPES.forEach(r => { BY[r.id] = r; });
let passed = 0;
function t(name, fn) { try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.stack.split('\n').slice(0, 3).join('\n  ')); process.exitCode = 1; } }
const reset = () => { Object.keys(mem).forEach(k => delete mem[k]); };
const ids = slots => Object.keys(slots).reduce((a, k) => a.concat(slots[k].map(e => e.id)), []);
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------------------------------------------------------------- weeks
t('weekStart is the local Monday', () => {
  assert.strictEqual(C.weekStart(new Date(2026, 11, 8, 10)), '2026-12-07');    // Tue
  assert.strictEqual(C.weekStart(new Date(2026, 11, 13, 23)), '2026-12-07');   // Sun
  assert.strictEqual(C.weekStart(new Date(2026, 11, 7, 0, 5)), '2026-12-07');  // Mon
});
t('an undated (pre-3.7) plan is kept and stamped with this week', () => {
  reset();
  localStorage.setItem('rasoi.plan.v1', JSON.stringify({ slots: { '0:lunch': [{ id: 5, servings: 4 }] } }));
  const d = C.Plan.data(new Date(2026, 11, 8));
  assert.strictEqual(d.slots['0:lunch'][0].id, 5);
  assert.strictEqual(d.week, '2026-12-07');
});
t('a new week starts empty; the old one becomes "last week"', () => {
  reset();
  localStorage.setItem('rasoi.plan.v1', JSON.stringify({ week: '2026-11-30', slots: { '0:lunch': [{ id: 5, servings: 4 }], '2:dinner': [{ id: 3, servings: 2, lock: true }] } }));
  const d = C.Plan.data(new Date(2026, 11, 8));
  assert.deepStrictEqual(d.slots, {});
  assert.strictEqual(d.week, '2026-12-07');
  assert.strictEqual(d.last.week, '2026-11-30');
  assert.strictEqual(d.last.slots['0:lunch'][0].id, 5);
  assert.strictEqual(JSON.parse(localStorage.getItem('rasoi.plan.v1')).week, '2026-12-07', 'roll-over is saved');
});
t('copy last week fills only empty meals and keeps servings', () => {
  const now = new Date(2026, 11, 8);
  C.Plan.add(0, 'lunch', 44, 3);
  const n = C.Plan.copyLast(now);
  const d = C.Plan.data(now);
  assert.strictEqual(n, 1, 'one meal copied');
  assert.strictEqual(d.slots['0:lunch'].length, 1); assert.strictEqual(d.slots['0:lunch'][0].id, 44, 'not overwritten');
  assert.strictEqual(d.slots['2:dinner'][0].id, 3); assert.strictEqual(d.slots['2:dinner'][0].servings, 2);
  assert.strictEqual(C.Plan.hasLast(now), true);
});
t('clear week keeps last week (so it can still be copied)', () => {
  C.Plan.clear();
  const d = C.Plan.data(new Date(2026, 11, 8));
  assert.deepStrictEqual(d.slots, {}); assert.strictEqual(d.last.week, '2026-11-30');
});
t('lock, replace and servings per meal', () => {
  reset();
  C.Plan.add(1, 'dinner', 5, 4);
  assert.strictEqual(C.Plan.setLock(1, 'dinner', 0, true), true);
  assert.strictEqual(C.Plan.slot(1, 'dinner')[0].lock, true);
  C.Plan.replace(1, 'dinner', 0, 3);
  const e = C.Plan.slot(1, 'dinner')[0];
  assert.strictEqual(e.id, 3); assert.strictEqual(e.servings, 4, 'servings kept on swap'); assert.ok(!e.lock, 'a swapped-in dish starts unlocked');
  C.Plan.setServings(1, 'dinner', 0, 7); assert.strictEqual(C.Plan.slot(1, 'dinner')[0].servings, 7);
  C.Plan.setServings(1, 'dinner', 0, 0); assert.strictEqual(C.Plan.slot(1, 'dinner')[0].servings, 1, 'never below 1');
});
t('recent picks: newest first, no duplicates, capped', () => {
  reset();
  [5, 3, 5, 44].forEach(id => C.Plan.noteRecent(id));
  assert.deepStrictEqual(C.Plan.recent().slice(0, 3), [44, 5, 3]);
  for (let i = 100; i < 130; i++) C.Plan.noteRecent(i);
  assert.ok(C.Plan.recent().length <= 12);
});

// ---------------------------------------------------------------- dish picker search
const find = (q, o) => C.dishSearch(q, RECIPES, DATA.syn, o || {});
const first = (q, o) => (find(q, o)[0] || {}).title;
t('picker search: English, partial and Hindi names', () => {
  assert.strictEqual(first('rajma'), 'Rajma Masala');
  assert.strictEqual(first('dal makhani'), 'Dal Makhani');
  assert.strictEqual(first('राजमा'), 'Rajma Masala');
  assert.ok(/Dosa/.test(first('डोसा')), first('डोसा'));
});
t('picker search: typos and Hinglish synonyms', () => {
  assert.ok(/Biryani/.test(first('biryni')), first('biryni'));
  assert.ok(/Paneer Butter Masala/.test(first('panner butter')), first('panner butter'));
  assert.ok(find('potato').some(r => /Aloo/.test(r.title)), 'potato finds aloo dishes');
  assert.ok(find('aloo').some(r => /Aloo/.test(r.title)));
});
t('picker search: empty query lists every dish, popular first', () => {
  const all = find('');
  assert.strictEqual(all.length, RECIPES.length);
  assert.ok((all[0].pop || 0) >= (all[all.length - 1].pop || 0));
});
t('picker filters: veg, quick, region, profile diet and avoid', () => {
  assert.ok(find('chicken', { veg: true }).every(r => r.diet === 'veg'));
  assert.ok(find('', { quick: true }).every(r => r.time && r.time <= 30));
  assert.ok(find('', { region: 'South' }).every(r => r.region === 'South'));
  assert.ok(find('', { diet: 'veg' }).every(r => r.diet === 'veg'));
  const noDairy = find('paneer', { avoid: ['dairy'] });
  assert.ok(noDairy.every(r => !/paneer/i.test(r.ing.map(x => x[1]).join(' '))), noDairy.slice(0, 3).map(r => r.title));
  assert.strictEqual(find('zzqxw').length, 0);
});

// ---------------------------------------------------------------- Fill my week
const BF = r => r.category === 'breakfast', MAIN = r => r.category === 'main' || r.category === 'rice';
t('fill my week: 21 meals, no repeats, the right course for each meal', () => {
  const out = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(7), today: 1 });
  assert.strictEqual(out.filled, 21);
  const all = ids(out.slots);
  assert.strictEqual(all.length, 21); assert.strictEqual(new Set(all).size, 21, 'no dish twice');
  for (let d = 0; d < 7; d++) {
    assert.ok(BF(BY[out.slots[d + ':breakfast'][0].id]), 'breakfast is a breakfast dish');
    assert.ok(MAIN(BY[out.slots[d + ':lunch'][0].id]) && MAIN(BY[out.slots[d + ':dinner'][0].id]), 'lunch/dinner are mains or rice');
  }
});
t('fill my week: mixes regions (no region over half the week, lunch and dinner differ each day)', () => {
  const out = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(11), today: 0 });
  const regs = {}; let same = 0;
  for (let d = 0; d < 7; d++) {
    const l = BY[out.slots[d + ':lunch'][0].id].region, n = BY[out.slots[d + ':dinner'][0].id].region;
    regs[l] = (regs[l] || 0) + 1; regs[n] = (regs[n] || 0) + 1; if (l === n) same++;
  }
  assert.ok(Object.keys(regs).length >= 4, JSON.stringify(regs));
  assert.ok(Math.max(...Object.values(regs)) <= 7, JSON.stringify(regs));
  assert.ok(same <= 1, 'lunch and dinner share a region on ' + same + ' days');
});
t('fill my week: veg profile gets only dishes that fit; avoid words respected', () => {
  const out = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(3), diet: 'veg', avoid: ['mushroom'] });
  ids(out.slots).forEach(id => {
    const r = BY[id];
    assert.ok(C.dietFits(r, r.ing.map(x => x[1]), 'veg'), r.title);
    assert.strictEqual(C.avoidHits(r.ing.map(x => x[1]), ['mushroom']).length, 0, r.title);
  });
  const nv = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(3), diet: 'nonveg' });
  assert.strictEqual(nv.filled, 21);
});
t('fill my week: keeps what is planned, fills only empty meals, never repeats a planned dish', () => {
  const slots = { '0:lunch': [{ id: 5, servings: 2, lock: true }], '3:dinner': [{ id: 3, servings: 6 }] };
  const out = C.autoPlan({ recipes: RECIPES, slots, rng: seeded(5) });
  assert.strictEqual(out.filled, 19);
  assert.strictEqual(out.slots['0:lunch'][0].id, 5); assert.strictEqual(out.slots['3:dinner'][0].id, 3);
  assert.strictEqual(ids(out.slots).filter(i => i === 5 || i === 3).length, 2);
});
t('fill my week: servings come from the profile, else the recipe', () => {
  const a = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(5), servings: 3 });
  assert.ok(ids(a.slots).length && Object.keys(a.slots).every(k => a.slots[k][0].servings === 3));
  const b = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(5) });
  Object.keys(b.slots).forEach(k => assert.strictEqual(b.slots[k][0].servings, BY[b.slots[k][0].id].servings || 1));
});
t('fill my week: prefers dishes the Kitchen can cook', () => {
  const pool = RECIPES.filter(r => MAIN(r) && r.diet === 'veg').sort((a, b) => (a.pop || 0) - (b.pop || 0));
  const can = {}; pool.slice(0, 3).forEach(r => { can[r.id] = true; });       // the three least popular veg mains
  const out = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(9), diet: 'veg', kitchen: { can } });
  const got = ids(out.slots);
  assert.ok(pool.slice(0, 3).every(r => got.includes(r.id)), 'all three cookable dishes are planned');
});
t('fill my week: uses what expires soon in the next meals', () => {
  const out = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(13), diet: 'veg', today: 2, kitchen: { soon: { spinach: 1 } } });
  const near = ['2:lunch', '2:dinner', '3:lunch', '3:dinner'].map(k => BY[out.slots[k][0].id]);
  assert.ok(near.some(r => r.ing.some(x => x[5] === 'spinach')), near.map(r => r.title));
});
t('shuffle one meal: a different dish, not one already in the week', () => {
  const base = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(21) }).slots;
  const was = base['4:lunch'][0].id;
  const out = C.autoPlan({ recipes: RECIPES, slots: base, only: ['4:lunch'], rng: seeded(22) });
  const now = out.slots['4:lunch'][0].id;
  assert.notStrictEqual(now, was);
  assert.strictEqual(ids(out.slots).filter(i => i === now).length, 1);
  assert.strictEqual(out.slots['4:lunch'][0].servings, base['4:lunch'][0].servings, 'servings kept');
});
t('shuffle the week: locked meals stay, unlocked ones change', () => {
  const base = C.autoPlan({ recipes: RECIPES, slots: {}, rng: seeded(31) }).slots;
  base['1:dinner'][0].lock = true;
  const keep = base['1:dinner'][0].id;
  const out = C.autoPlan({ recipes: RECIPES, slots: base, reshuffle: true, rng: seeded(32) });
  assert.strictEqual(out.slots['1:dinner'][0].id, keep);
  const changed = Object.keys(base).filter(k => k !== '1:dinner' && out.slots[k][0].id !== base[k][0].id).length;
  assert.ok(changed >= 15, changed + ' of 20 changed');
});

// ---------------------------------------------------------------- week -> shopping list, minus the Kitchen
const store = K.createStore(K.memStorage());
const plan2 = { slots: { '0:lunch': [{ id: 5, servings: 4 }], '2:lunch': [{ id: 5, servings: 4 }] } };
t('week list without a Kitchen = the old planner list', () => {
  const w = K.weekList(plan2, BY, [], DATA, { basics: false });
  const old = C.planToListItems(plan2, BY);
  assert.strictEqual(w.items.length, old.length);
  assert.strictEqual(w.covered.length, 0);
  const rajma = C.mergeList(w.items).find(m => /Rajma/.test(m.name));
  assert.strictEqual(rajma.qty, 2); assert.strictEqual(rajma.unit, 'cup', 'two meals merged: 1 + 1 cup');
});
t('week list takes off what the Kitchen has (enough → gone, some → only the rest)', () => {
  store.replaceAll([{ key: 'rajma', name: 'rajma', qty: 1, unit: 'kg' }, { key: 'onion', name: 'onion', qty: 1, unit: 'pcs' }, { key: 'tomato', name: 'tomato', qty: 10, unit: 'pcs' }]);
  const w = K.weekList(plan2, BY, store.items(), DATA, { basics: true });
  const m = C.mergeList(w.items), names = m.map(x => x.name).join('|');
  assert.ok(!/Rajma/.test(names), 'rajma covered: ' + names);
  assert.ok(!/Tomato/.test(names), 'tomatoes covered (6 of 10)');
  const onion = m.find(x => /Onion/.test(x.name));
  assert.ok(onion && onion.qty === 3, 'onions: 4 needed, 1 in the Kitchen -> 3 ' + JSON.stringify(onion));
  assert.ok(!/^Salt$|^Oil$/m.test(m.map(x => x.name).join('\n')), 'untracked basics assumed');
  assert.ok(w.covered.indexOf('rajma') !== -1 && w.covered.indexOf('tomato') !== -1, w.covered);
  assert.ok(w.items.every(x => String(x.id).indexOf('p:') === 0 && x.recipeId === 5), 'planner items, same shape');
});
t('week list: a Kitchen that runs out over the week is not counted twice', () => {
  store.replaceAll([{ key: 'rajma', name: 'rajma', qty: 1, unit: 'cup' }]);
  const w = K.weekList(plan2, BY, store.items(), DATA, { basics: true });
  const rajma = C.mergeList(w.items).find(x => /Rajma/.test(x.name));
  assert.ok(rajma && rajma.qty === 1 && rajma.unit === 'cup', 'first meal uses the 1 cup, the second needs 1 cup more: ' + JSON.stringify(rajma && [rajma.qty, rajma.unit]));
});

console.log(`v370: ${passed} passed` + (process.exitCode ? ', FAILURES above' : ''));
