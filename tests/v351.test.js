// v3.5.1 regressions (work/AUDIT-v35.md) for pure logic in assets/js/core.js.
//   node tests/v351.test.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs');
const mem = {};
global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const C = require('../assets/js/core.js');
const API = path.join(__dirname, '..', 'static', 'api', 'recipes.json');
let passed = 0;
function t(name, fn) { try { fn(); passed++; } catch (e) { console.error('FAIL:', name, '\n ', e.message); process.exitCode = 1; } }

// ---- A11: the planner took exact titles only ("Rajma" -> "Pick a dish", the typed text vanished).
const recipes = fs.existsSync(API) ? JSON.parse(fs.readFileSync(API, 'utf8')).recipes : [
  { id: 2, title: 'Chole (Punjabi Chana Masala)', hi: 'छोले', pop: 95 }, { id: 3, title: 'Dal Makhani', hi: 'दाल मखनी', pop: 97 },
  { id: 5, title: 'Rajma Masala', hi: 'राजमा मसाला', pop: 95 }, { id: 100, title: 'Rajma Gogji', hi: 'राजमा गोगजी', pop: 40 },
  { id: 44, title: 'Idli', hi: 'इडली', pop: 94 }, { id: 146, title: 'Idli Podi (Gunpowder)', hi: 'इडली पोडी', pop: 40 }];
const title = q => { const r = C.pickDish(q, recipes); return r ? r.title : null; };
t('A11 pickDish: exact title wins', () => { assert.strictEqual(title('dal makhani'), 'Dal Makhani'); assert.strictEqual(title('Idli'), 'Idli'); });
t('A11 pickDish: a partial name picks the most popular dish that has it', () => {
  assert.strictEqual(title('Rajma'), 'Rajma Masala');
  assert.strictEqual(title('chole'), 'Chole (Punjabi Chana Masala)');
  assert.strictEqual(title('  RAJMA  '), 'Rajma Masala');
});
t('A11 pickDish: Hindi names work', () => { assert.strictEqual(title('राजमा'), 'Rajma Masala'); assert.strictEqual(title('दाल मखनी'), 'Dal Makhani'); });
t('A11 pickDish: a near spelling still finds it (search ranking)', () => { assert.strictEqual(title('rajmah masala'), 'Rajma Masala'); });
t('A11 pickDish: nothing for junk or a too-short query', () => {
  assert.strictEqual(C.pickDish('', recipes), null); assert.strictEqual(C.pickDish('r', recipes), null);
  assert.strictEqual(C.pickDish('zzqx', recipes), null); assert.strictEqual(C.pickDish('rajma', []), null);
});

// ---- A13: a list item without a name (old or hand-edited data) showed "undefined" on /list/.
t('A13 List.items drops entries with no name; good ones stay', () => {
  mem['rasoi.list.v1'] = JSON.stringify({ items: [{}, null, { name: null, qty: 'abc' }, { id: 'x', name: 'Onion', qty: 1, unit: '' }] });
  const items = C.List.items();
  assert.strictEqual(items.length, 1); assert.strictEqual(items[0].name, 'Onion');
});
t('A13 List.data survives a non-object item list', () => {
  mem['rasoi.list.v1'] = JSON.stringify({ items: 'oops' });
  assert.deepStrictEqual(C.List.items(), []);
});

console.log('v351: ' + passed + ' passed' + (process.exitCode ? ', some FAILED' : ', 0 failed'));
