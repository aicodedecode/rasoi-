// Node tests for assets/js/kitchen.js: the quick-add parser (English, Hinglish, Devanagari, speech without commas),
// unit conversion, merging stock, the "I cooked this" deduction (scaling, unit mismatch, never below zero), undo, backup.
// Run: node tests/kitchen.test.js        (data: tests/fixtures/kitchen-index.json from php tools/kitchen_fixture.php)
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../assets/js/kitchen.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'kitchen-index.json'), 'utf8'));
data.kitchen = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'kitchen_units.json'), 'utf8'));

let passed = 0;
function t(name, fn) { try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; } }
const P = s => K.parse(s, data).map(r => [r.key || (r.choices ? '?' : 'custom:' + r.name), r.qty, r.unit]);
const one = s => { const r = P(s); assert.strictEqual(r.length, 1, s + ' -> ' + JSON.stringify(r)); return r[0]; };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, (msg || '') + ' ' + a + ' != ' + b);

// ------------------------------------------------------------------ parser (≥ 40 cases)
const cases = [
  // [input, [key, qty, unit]]
  ['1kg gobi', ['cauliflower', 1, 'kg']],
  ['1 kg salt', ['salt', 1, 'kg']],
  ['300gm chilli', ['green chilli', 300, 'g']],
  ['2 litre doodh', ['milk', 2, 'l']],
  ['12 ande', ['egg', 12, 'pcs']],
  ['aadha kilo pyaz', ['onion', 0.5, 'kg']],
  ['250 g paneer', ['paneer', 250, 'g']],
  ['1.5kg aloo', ['potato', 1.5, 'kg']],
  ['1/2 kg tamatar', ['tomato', 0.5, 'kg']],
  ['½ kg tomatoes', ['tomato', 0.5, 'kg']],
  ['1½ kg atta', ['atta', 1.5, 'kg']],
  ['1 1/2 kg rice', ['rice', 1.5, 'kg']],
  ['one kg sugar', ['sugar', 1, 'kg']],
  ['two dozen eggs', ['egg', 24, 'pcs']],
  ['a dozen eggs', ['egg', 12, 'pcs']],
  ['ek kilo cheeni', ['sugar', 1, 'kg']],
  ['do kilo chawal', ['rice', 2, 'kg']],
  ['teen packet maggi', ['custom:maggi', 3, 'packet']],
  ['char gaddi palak', ['spinach', 4, 'bunch']],
  ['paanch nimbu', ['lemon', 5, 'pcs']],
  ['dedh kilo aloo', ['potato', 1.5, 'kg']],
  ['dhai sau gram paneer', ['paneer', 250, 'g']],
  ['paav paneer', ['paneer', 250, 'g']],
  ['pav kilo adrak', ['ginger', 250, 'g']],
  ['do paav tamatar', ['tomato', 500, 'g']],
  ['sawa kilo pyaz', ['onion', 1.25, 'kg']],
  ['paune do kilo atta', ['atta', 1.75, 'kg']],
  ['half kg butter', ['butter', 0.5, 'kg']],
  ['half a kilo onions', ['onion', 0.5, 'kg']],
  ['one and a half litre milk', ['milk', 1.5, 'l']],
  ['500 ml oil', ['oil', 500, 'ml']],
  ['1 ltr mustard oil', ['mustard oil', 1, 'l']],
  ['2 liters milk', ['milk', 2, 'l']],
  ['3 tbsp ghee', ['ghee', 3, 'tbsp']],
  ['2 tsp haldi', ['turmeric', 2, 'tsp']],
  ['1 cup curd', ['curd', 1, 'cup']],
  ['6 pcs onion', ['onion', 6, 'pcs']],
  ['2 bunch dhaniya', ['coriander leaves', 2, 'bunch']],
  ['gobi 1 kg', ['cauliflower', 1, 'kg']],
  ['paneer 200 grams', ['paneer', 200, 'g']],
  ['1,000 g besan', ['besan', 1000, 'g']],
  ['1kg गोभी', ['cauliflower', 1, 'kg']],
  ['२ लीटर दूध', ['milk', 2, 'l']],
  ['१२ अंडे', ['egg', 12, 'pcs']],
  ['आधा किलो प्याज़', ['onion', 0.5, 'kg']],
  ['दो किलो आलू', ['potato', 2, 'kg']],
  ['एक किलो नमक', ['salt', 1, 'kg']],
  ['250 ग्राम पनीर', ['paneer', 250, 'g']],
  ['5 kgs basmati rice', ['rice', 5, 'kg']],
  ['4 cloves garlic', ['garlic', 20, 'g']],
  ['salt', ['salt', null, 'pcs']],
  ['200gms of paneer', ['paneer', 200, 'g']],
  ['1 kilo fresh tomatoes', ['tomato', 1, 'kg']],
  ['4 pav', ['bread', 4, 'pcs']],
];
cases.forEach(([inp, exp]) => t('parse "' + inp + '"', () => assert.deepStrictEqual(one(inp), exp)));
t('parser has at least 40 single-item cases', () => assert.ok(cases.length >= 40, String(cases.length)));

const USER = '1kg gobi, 1kg salt, 300gm chilli, 2 litre doodh, 12 ande, aadha kilo pyaz, 250 g paneer';
t("the user's sentence", () => assert.deepStrictEqual(P(USER), [
  ['cauliflower', 1, 'kg'], ['salt', 1, 'kg'], ['green chilli', 300, 'g'], ['milk', 2, 'l'], ['egg', 12, 'pcs'], ['onion', 0.5, 'kg'], ['paneer', 250, 'g']]));
t('"chilli" is asked about: green chilli by default, other chillies offered', () => {
  const r = K.parse('300gm chilli', data)[0];
  assert.strictEqual(r.key, 'green chilli');
  assert.ok(r.choices.includes('dried red chilli') && r.choices.includes('red chilli powder'));
});
t('"dal" has no default: the cook must pick', () => {
  const r = K.parse('1 kg dal', data)[0];
  assert.strictEqual(r.key, null); assert.ok(r.choices.includes('toor dal') && r.choices.includes('moong dal'));
});
t('speech without commas (Chrome gives none)', () => assert.deepStrictEqual(P('1 kg gobi 1 kg salt 300 gram chilli 2 litre doodh 12 ande'),
  [['cauliflower', 1, 'kg'], ['salt', 1, 'kg'], ['green chilli', 300, 'g'], ['milk', 2, 'l'], ['egg', 12, 'pcs']]));
t('name first without commas', () => assert.deepStrictEqual(P('gobi 1 kg aloo 2 kg'), [['cauliflower', 1, 'kg'], ['potato', 2, 'kg']]));
t('"and" / "aur" / "और" / new lines separate items', () => assert.deepStrictEqual(P('1 kg aloo and 2 kg pyaz aur 1 kg tamatar और 500 g paneer\n2 l doodh'),
  [['potato', 1, 'kg'], ['onion', 2, 'kg'], ['tomato', 1, 'kg'], ['paneer', 500, 'g'], ['milk', 2, 'l']]));
t('Hinglish sentence', () => assert.deepStrictEqual(P('ek kilo aloo, aadha kilo tamatar, do gaddi palak, das ande aur ek packet doodh'),
  [['potato', 1, 'kg'], ['tomato', 0.5, 'kg'], ['spinach', 2, 'bunch'], ['egg', 10, 'pcs'], ['milk', 1, 'packet']]));
t('Devanagari sentence', () => assert.deepStrictEqual(P('एक किलो गोभी, आधा किलो प्याज, दो लीटर दूध, बारह अंडे'),
  [['cauliflower', 1, 'kg'], ['onion', 0.5, 'kg'], ['milk', 2, 'l'], ['egg', 12, 'pcs']]));
t('unknown things are kept as custom items', () => { const r = K.parse('2 packet maggi', data)[0]; assert.strictEqual(r.key, null); assert.strictEqual(r.known, false); assert.strictEqual(r.name, 'maggi'); });
t('a number with no name is flagged', () => assert.strictEqual(K.parse('2 kg', data)[0].error, 'noname'));
t('empty input', () => assert.deepStrictEqual(K.parse('  , ,', data), []));
t('Hinglish typos still match (tamatr)', () => assert.strictEqual(one('1 kg tamatr')[0], 'tomato'));
t('"1 point 5 kg" from speech', () => assert.deepStrictEqual(one('1 point 5 kg aloo'), ['potato', 1.5, 'kg']));

// ------------------------------------------------------------------ conversion
t('g <-> kg, ml <-> l', () => { assert.strictEqual(K.convert(1500, 'g', 'kg', 'x', data), 1.5); assert.strictEqual(K.convert(0.5, 'l', 'ml', 'milk', data), 500); });
t('spoons and cups are volume', () => { assert.strictEqual(K.convert(1, 'tbsp', 'tsp', 'x', data), 3); assert.strictEqual(K.convert(1, 'cup', 'ml', 'x', data), 240); });
t('tsp salt -> grams uses the catalogue (6 g)', () => near(K.convert(1.25, 'tsp', 'g', 'salt', data), 7.5));
t('onions counted -> kg via the piece table (150 g)', () => near(K.convert(2, '', 'kg', 'onion', data), 0.3));
t('kg -> onions', () => near(K.convert(0.6, 'kg', 'pcs', 'onion', data), 4));
t('egg 50 g, green chilli 5 g, garlic clove 5 g, tomato 100 g, potato 150 g', () => {
  near(K.convert(1, 'pcs', 'g', 'egg', data), 50); near(K.convert(1, '', 'g', 'green chilli', data), 5);
  near(K.convert(1, 'cloves', 'g', 'garlic', data), 5); near(K.convert(1, '', 'g', 'tomato', data), 100); near(K.convert(1, '', 'g', 'potato', data), 150);
});
t('ml of oil -> grams uses density', () => near(K.convert(100, 'ml', 'g', 'oil', data), 92));
t('tbsp oil -> ml', () => near(K.convert(3, 'tbsp', 'ml', 'oil', data), 45));
t('unrelated units give null', () => { assert.strictEqual(K.convert(1, 'packet', 'g', 'milk', data), null); assert.strictEqual(K.convert(1, 'pcs', 'kg', 'saffron', data), null); });
t('tidy picks a friendly unit', () => {
  assert.deepStrictEqual(K.tidy(1250, 'g'), { qty: 1.25, unit: 'kg' }); assert.deepStrictEqual(K.tidy(0.25, 'kg'), { qty: 250, unit: 'g' });
  assert.deepStrictEqual(K.tidy(1500, 'ml'), { qty: 1.5, unit: 'l' }); assert.deepStrictEqual(K.tidy(2, 'dozen'), { qty: 24, unit: 'pcs' });
});
t('amountText', () => { assert.strictEqual(K.amountText(1.25, 'kg'), '1.25 kg'); assert.strictEqual(K.amountText(250, 'g'), '250 g'); assert.strictEqual(K.amountText(0.5, 'packet'), '½ packet'); });

// ------------------------------------------------------------------ store + merge
const NOW = '2026-12-04T03:00:00.000Z';
function fresh() { return K.createStore(K.memStorage()); }
t('add the user sentence to an empty kitchen', () => {
  const s = fresh(); s.add(K.parse(USER, data), data, NOW);
  assert.strictEqual(s.count(), 7);
  const onion = s.items().find(x => x.key === 'onion');
  assert.deepStrictEqual([onion.qty, onion.unit], [500, 'g']);
});
t('merge: 1 kg + 500 g potatoes = 1.5 kg', () => {
  const s = fresh(); s.add(K.parse('1 kg aloo', data), data, NOW); s.add(K.parse('500 g potato', data), data, NOW);
  const p = s.items().filter(x => x.key === 'potato'); assert.strictEqual(p.length, 1); assert.deepStrictEqual([p[0].qty, p[0].unit], [1.5, 'kg']);
});
t('merge: 600 g + 600 g = 1.2 kg', () => { const s = fresh(); s.add(K.parse('600 g paneer', data), data); s.add(K.parse('600 g paneer', data), data); assert.deepStrictEqual([s.items()[0].qty, s.items()[0].unit], [1.2, 'kg']); });
t('merge: 1 l + 500 ml milk = 1.5 l', () => { const s = fresh(); s.add(K.parse('1 l doodh, 500 ml milk', data), data); assert.deepStrictEqual([s.items()[0].qty, s.items()[0].unit], [1.5, 'l']); });
t('merge: 1 kg onions + 4 onions (via 150 g) = 1.6 kg', () => { const s = fresh(); s.add(K.parse('1 kg pyaz', data), data); s.add(K.parse('4 onions', data), data); const o = s.items(); assert.strictEqual(o.length, 1); assert.deepStrictEqual([o[0].qty, o[0].unit], [1.6, 'kg']); });
t('merge: milk packets and litres stay apart', () => { const s = fresh(); s.add(K.parse('2 packet doodh, 1 l milk', data), data); assert.strictEqual(s.items().length, 2); });
t('an amount fills a "have some" line', () => { const s = fresh(); s.add(K.parse('salt', data), data); s.add(K.parse('1 kg salt', data), data); assert.deepStrictEqual([s.items().length, s.items()[0].qty, s.items()[0].unit], [1, 1, 'kg']); });
t('low stock', () => {
  const s = fresh(); s.add(K.parse('300 g paneer', data), data);
  const it = s.items()[0]; s.update(it.id, { low: { qty: 0.5, unit: 'kg' } });
  assert.strictEqual(K.isLow(s.items()[0], data), true);
  s.update(it.id, { qty: 600 }); assert.strictEqual(K.isLow(s.get(it.id), data), false);
  s.update(it.id, { qty: -5 }); assert.strictEqual(s.get(it.id).qty, 0, 'never negative'); assert.strictEqual(K.isLow(s.get(it.id), data), true);
});
t('import cleans bad data', () => {
  const b = K.parseBackup(JSON.stringify({ items: [{ key: 'onion', qty: -3, unit: 'kg' }, { key: '<img src=x>', qty: 'lots', unit: 'bucket' }, null, 5] }));
  assert.strictEqual(b.items.length, 2); assert.strictEqual(b.items[0].qty, 0); assert.strictEqual(b.items[1].qty, null); assert.strictEqual(b.items[1].unit, 'pcs');
  assert.throws(() => K.parseBackup('{"x":1}'));
});
t('export -> import round trip', () => { const s = fresh(); s.add(K.parse(USER, data), data); const b = K.parseBackup(K.exportJson(s)); assert.strictEqual(b.items.length, 7); });

// ------------------------------------------------------------------ deduction
const aloo = data.recipes.find(r => r.slug === 'aloo-gobi'), ings = aloo.ing.map(K.ingFromRow);
function kitchen(text) { const s = fresh(); s.add(K.parse(text, data), data, NOW); return s; }
const byKey = (lines, k) => lines.find(l => l.key === k);
t('Aloo Gobi for 4 (its own servings): gobi head 600 g, 2 potatoes 300 g, salt 7.5 g', () => {
  const s = kitchen(USER + ', 2 kg aloo, 1 kg tamatar');
  const lines = K.plan(ings, aloo.servings, 4, s.items(), data, { basics: true });
  near(byKey(lines, 'cauliflower').amount, 0.6); assert.strictEqual(byKey(lines, 'cauliflower').unit, 'kg');
  near(byKey(lines, 'potato').amount, 0.3); near(byKey(lines, 'salt').amount, 0.0075);
  near(byKey(lines, 'green chilli').amount, 10); assert.strictEqual(byKey(lines, 'green chilli').unit, 'g');
  near(byKey(lines, 'onion').amount, 150); near(byKey(lines, 'tomato').amount, 0.1);
  assert.strictEqual(byKey(lines, 'turmeric').status, 'assumed', 'untracked basics are assumed');
  assert.strictEqual(byKey(lines, 'ginger').status, 'missing');
  assert.ok(!lines.some(l => l.key === 'water'));
});
t('scaling: Aloo Gobi for 8 doubles every amount', () => {
  const s = kitchen('5 kg gobi, 5 kg aloo');
  const l4 = K.plan(ings, 4, 4, s.items(), data), l8 = K.plan(ings, 4, 8, s.items(), data);
  near(byKey(l8, 'potato').amount, 2 * byKey(l4, 'potato').amount); near(byKey(l8, 'cauliflower').amount, 1.2);
});
t('scaling down to 1 serving', () => { const s = kitchen('1 kg aloo'); near(byKey(K.plan(ings, 4, 1, s.items(), data), 'potato').amount, 0.075); });
t('shortfall: 100 g potatoes for 300 g needed', () => {
  const s = kitchen('100 g aloo'); const l = byKey(K.plan(ings, 4, 4, s.items(), data), 'potato');
  assert.strictEqual(l.status, 'short'); near(l.amount, 100); near(l.short, 200);
});
t('empty stock line counts as missing', () => { const s = kitchen('1 kg aloo'); s.update(s.items()[0].id, { qty: 0 }); assert.strictEqual(byKey(K.plan(ings, 4, 4, s.items(), data), 'potato').status, 'missing'); });
t('"to taste" uses a documented default (salt 5 g a batch), other to-taste lines are skipped', () => {
  const rows = [{ id: 1, name: 'Salt', qty: null, unit: '', key: 'salt' }, { id: 2, name: 'Coriander leaves', qty: null, unit: '', key: 'coriander leaves' }];
  const s = kitchen('1 kg namak, 1 bunch dhaniya');
  const l = K.plan(rows, 4, 8, s.items(), data);
  assert.strictEqual(l[0].status, 'default'); near(l[0].amount, 0.01); assert.strictEqual(l[1].status, 'skip'); assert.strictEqual(l[1].on, false);
});
t('pinch converts through grams', () => { const s = kitchen('100 g hing'); const l = K.plan([{ id: 1, name: 'Hing', qty: 1, unit: 'pinch', key: 'asafoetida' }], 4, 4, s.items(), data)[0]; near(l.amount, 0.4); });
t('units that do not relate are flagged, not guessed', () => {
  const s = kitchen('2 packet doodh'); const l = K.plan([{ id: 1, name: 'Milk', qty: 1, unit: 'cup', key: 'milk' }], 1, 1, s.items(), data)[0];
  assert.strictEqual(l.status, 'nounit'); assert.strictEqual(l.on, false);
});
t('the same ingredient twice draws from what is left', () => {
  const s = kitchen('40 ml oil');
  const l = K.plan([{ id: 1, name: 'Oil', qty: 2, unit: 'tbsp', key: 'oil' }, { id: 2, name: 'Oil', qty: 2, unit: 'tbsp', key: 'oil' }], 1, 1, s.items(), data);
  near(l[0].amount, 30); near(l[1].amount, 10); near(l[1].short, 20);
});
t('apply: deducts, never below zero, logs the recipe', () => {
  const s = kitchen('100 g aloo, 1 kg gobi');
  const lines = K.plan(ings, 4, 4, s.items(), data);
  lines.forEach(l => { if (l.key === 'potato') l.amount = 999; });   // an edit bigger than the stock
  const e = K.apply(s, lines, { recipeId: aloo.id, slug: aloo.slug, title: aloo.title, servings: 4 }, NOW);
  const p = s.items().find(x => x.key === 'potato'), g = s.items().find(x => x.key === 'cauliflower');
  assert.strictEqual(p.qty, 0); assert.deepStrictEqual([g.qty, g.unit], [400, 'g']);
  assert.strictEqual(s.log()[0].id, e.id); assert.strictEqual(e.servings, 4); assert.ok(e.short.some(x => x.key === 'ginger'));
});
t('unticked lines are left alone', () => {
  const s = kitchen('1 kg gobi'); const lines = K.plan(ings, 4, 4, s.items(), data); lines.forEach(l => { l.on = false; });
  K.apply(s, lines, {}, NOW); assert.strictEqual(s.items()[0].qty, 1);
});
t('undo puts everything back (even across kg -> g)', () => {
  const s = kitchen(USER + ', 2 kg aloo'); const before = JSON.stringify(s.items().map(x => [x.key, x.qty, x.unit]));
  const e = K.apply(s, K.plan(ings, 4, 4, s.items(), data), {}, NOW);
  assert.notStrictEqual(JSON.stringify(s.items().map(x => [x.key, x.qty, x.unit])), before);
  assert.strictEqual(K.undo(s, e.id, data, NOW), true);
  assert.strictEqual(JSON.stringify(s.items().map(x => [x.key, x.qty, x.unit])), before);
  assert.strictEqual(K.undo(s, e.id, data, NOW), false, 'only once'); assert.strictEqual(s.log()[0].undone, true);
});
t('undo re-creates an item deleted after cooking', () => {
  const s = kitchen('1 kg gobi'); const e = K.apply(s, K.plan(ings, 4, 4, s.items(), data), {}, NOW);
  s.remove(s.items()[0].id); K.undo(s, e.id, data, NOW); assert.deepStrictEqual([s.items()[0].qty, s.items()[0].unit], [600, 'g']);
});
t('status: "you have everything" / "missing 2"', () => {
  const full = kitchen('5 kg gobi, 5 kg aloo, 2 kg pyaz, 2 kg tamatar, 200 g adrak, 100 g hari mirch, 100 g jeera, 100 g amchur, 200 g dhaniya, 100 g kashmiri chilli powder');
  const st = K.status(ings, 4, 4, full.items(), data, { basics: true });
  assert.strictEqual(st.missing, 0, JSON.stringify(st.missingLines.map(l => l.key))); assert.strictEqual(st.canCook, true);
  const part = kitchen('5 kg gobi, 5 kg aloo, 2 kg pyaz, 2 kg tamatar, 100 g hari mirch, 100 g jeera, 100 g amchur, 200 g dhaniya');
  const st2 = K.status(ings, 4, 4, part.items(), data, { basics: true });
  assert.deepStrictEqual(st2.missingLines.map(l => l.key).sort(), ['ginger', 'kashmiri chilli powder']); assert.strictEqual(st2.canCook, false);
});
t('status: without "basics" the untracked staples are missing', () => {
  const s = kitchen('5 kg gobi'); assert.ok(K.status(ings, 4, 4, s.items(), data, { basics: false }).missingLines.some(l => l.key === 'turmeric'));
});
t('status: an empty kitchen can cook nothing', () => assert.strictEqual(K.status(ings, 4, 4, [], data, { basics: true }).canCook, false));

console.log(passed + ' kitchen checks passed' + (process.exitCode ? ' (with failures)' : ''));
