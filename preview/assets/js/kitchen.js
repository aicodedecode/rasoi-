/* Rasoi kitchen inventory: pure logic + a localStorage store. No DOM.
   - parse("1kg gobi, 300gm chilli, aadha kilo pyaz") -> preview rows {name, key, qty, unit, choices}
   - convert between units (g/kg, ml/l, spoons, cups, pieces) with per-ingredient weights (api/recipes.json "units" + "kitchen")
   - merge new stock into what is there, plan and apply a "cooked this" deduction (never below zero), undo it
   Works as a browser global (Rasoi.Kitchen) and as a CommonJS module for tests (tests/kitchen.test.js). See docs/INVENTORY.md. */
(function (root, factory) {
  var core = (typeof module === 'object' && module.exports) ? require('./core.js') : root.Rasoi;
  var api = factory(core);
  if (typeof module === 'object' && module.exports) { module.exports = api; } else { root.RasoiKitchen = api; if (root.Rasoi) root.Rasoi.Kitchen = api; }
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  // ------------------------------------------------------------------ units
  // Units the store keeps. Anything in a recipe that is not here (sprig, inch, cloves…) converts through grams.
  var FAM = { g: ['mass', 1], kg: ['mass', 1000], ml: ['vol', 1], l: ['vol', 1000], cup: ['vol', 240], tbsp: ['vol', 15], tsp: ['vol', 5],
              pcs: ['count', 1], '': ['count', 1], dozen: ['count', 12], packet: ['packet', 1], bunch: ['bunch', 1] };
  var STORE_UNITS = ['g', 'kg', 'ml', 'l', 'pcs', 'packet', 'bunch', 'tbsp', 'tsp', 'cup'];
  var UNIT_WORDS = {
    kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramme', 'kilogrammes', 'kilogrm', 'किलो', 'किग्रा', 'केजी', 'किलोग्राम'],
    g: ['g', 'gm', 'gms', 'gram', 'grams', 'gramme', 'grammes', 'gr', 'grm', 'grms', 'ग्राम', 'ग्रा'],
    ml: ['ml', 'mls', 'millilitre', 'milliliter', 'millilitres', 'milliliters', 'मिली', 'एमएल'],
    l: ['l', 'lt', 'ltr', 'ltrs', 'litre', 'liter', 'litres', 'liters', 'lit', 'लीटर', 'लिटर'],
    dozen: ['dozen', 'dozens', 'darjan', 'doz', 'dz', 'दर्जन'],
    pcs: ['pcs', 'pc', 'piece', 'pieces', 'nos', 'no', 'nag', 'पीस', 'नग'],
    packet: ['packet', 'packets', 'pkt', 'pkts', 'pack', 'packs', 'paket', 'pouch', 'पैकेट'],
    bunch: ['bunch', 'bunches', 'gaddi', 'gaddiyan', 'gaddiyaan', 'gadi', 'गड्डी', 'गड्डियाँ', 'गुच्छा'],
    tbsp: ['tbsp', 'tbs', 'tablespoon', 'tablespoons', 'chammach', 'chamach', 'चम्मच'],
    tsp: ['tsp', 'teaspoon', 'teaspoons'],
    cup: ['cup', 'cups', 'कप']
  };
  var UNIT_OF = {};
  Object.keys(UNIT_WORDS).forEach(function (u) { UNIT_WORDS[u].forEach(function (w) { UNIT_OF[w] = u; }); });

  function unitName(u) { u = String(u || '').trim().toLowerCase(); return UNIT_OF[u] || (u === 'cloves' || u === 'clove' ? 'cloves' : u); }
  function fam(u) { var f = FAM[u]; return f ? f[0] : 'u:' + u; }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  function kd(data) { return (data && data.kitchen) || {}; }
  function num(x) { return typeof x === 'number' && isFinite(x); }

  /** Grams in one `unit` of ingredient `key` (piece, spoon, cup, sprig…), or null if we can't tell. */
  function unitGrams(key, unit, data) {
    var k = kd(data), cat = (data && data.units && data.units[key]) || {}, own = (k.units && k.units[key]) || {};
    if (unit === 'g') return 1;
    if (unit === 'kg') return 1000;
    if (unit === 'pcs' || unit === '' || unit === 'dozen') {
      var pc = (k.pieces && num(k.pieces[key])) ? k.pieces[key] : (num(cat['']) ? cat[''] : null);
      return pc === null ? null : pc * (unit === 'dozen' ? 12 : 1);
    }
    if (num(own[unit])) return own[unit];
    if (num(cat[unit])) return cat[unit];
    if (fam(unit) === 'vol') {
      var d = k.density && num(k.density[key]) ? k.density[key] : (num(cat.cup) ? cat.cup / 240 : 1);
      return FAM[unit][1] * d;
    }
    if (k.generic && num(k.generic[unit])) return k.generic[unit];
    return null;
  }

  /** qty in `from` expressed in `to` for ingredient `key`; null when the two can't be related. */
  function convert(qty, from, to, key, data) {
    if (!num(qty)) return null;
    from = unitName(from); to = unitName(to);
    if (from === to) return qty;
    var a = FAM[from], b = FAM[to];
    if (a && b && a[0] === b[0]) return qty * a[1] / b[1];
    var ga = unitGrams(key, from, data), gb = unitGrams(key, to, data);
    if (ga === null || gb === null || !gb) return null;
    return qty * ga / gb;
  }

  /** A friendly unit for an amount: 1250 g -> 1.25 kg, 0.25 kg -> 250 g, 1500 ml -> 1.5 l, 0.5 l -> 500 ml. */
  function tidy(qty, unit) {
    if (!num(qty)) return { qty: qty, unit: unit };
    if (unit === 'g' && qty >= 1000) return { qty: r3(qty / 1000), unit: 'kg' };
    if (unit === 'kg' && qty > 0 && qty < 1) return { qty: Math.round(qty * 1000 * 10) / 10, unit: 'g' };
    if (unit === 'ml' && qty >= 1000) return { qty: r3(qty / 1000), unit: 'l' };
    if (unit === 'l' && qty > 0 && qty < 1) return { qty: Math.round(qty * 1000 * 10) / 10, unit: 'ml' };
    if (unit === 'dozen') return { qty: r3(qty * 12), unit: 'pcs' };
    if (unit === '') return { qty: r3(qty), unit: 'pcs' };
    return { qty: unit === 'g' || unit === 'ml' ? Math.round(qty * 10) / 10 : r3(qty), unit: unit };
  }

  /** "1.25 kg", "250 g", "12 pcs", "½ packet": numbers as a cook reads them. */
  function amountText(qty, unit) {
    if (!num(qty)) return '';
    var n;
    if (unit === 'g' || unit === 'ml') n = String(Math.round(qty));
    else if (unit === 'kg' || unit === 'l') n = String(Math.round(qty * 100) / 100);
    else n = C.formatQty(qty);
    return n + (unit ? ' ' + unit : '');
  }

  // ------------------------------------------------------------------ number words
  var NUMW = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100, half: 0.5, quarter: 0.25,
    ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, chār: 4, paanch: 5, panch: 5, paach: 5, panj: 5, chhe: 6, chhah: 6, chah: 6, che: 6, chhey: 6,
    saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, gyara: 11, barah: 12, baarah: 12, bara: 12, pandrah: 15, bees: 20, pachas: 50, sau: 100,
    aadha: 0.5, adha: 0.5, aadhi: 0.5, aadhe: 0.5, adhi: 0.5, aada: 0.5, dedh: 1.5, dhedh: 1.5, derh: 1.5, dedhh: 1.5, dhai: 2.5, dhaai: 2.5, adhai: 2.5, arhai: 2.5,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12,
    'बीस': 20, 'पचास': 50, 'सौ': 100, 'आधा': 0.5, 'आधी': 0.5, 'आधे': 0.5, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5
  };
  var MULT = { sau: 100, hundred: 100, 'सौ': 100, hazaar: 1000, hazar: 1000, thousand: 1000, 'हज़ार': 1000, 'हजार': 1000 };
  var SAWA = { sawa: 0.25, sava: 0.25, 'सवा': 0.25 }, PAUNE = { paune: -0.25, pone: -0.25, 'पौने': -0.25 };
  var PAAV = { paav: 1, pav: 1, pao: 1, paw: 1, paau: 1, 'पाव': 1, 'पाओ': 1 };
  var GLYPH = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  var FILLER = { of: 1, the: 1, some: 1, approx: 1, approximately: 1, around: 1, about: 1, roughly: 1, lagbhag: 1, takriban: 1, ka: 1, ki: 1, ke: 1, ko: 1,
                 hai: 1, hain: 1, add: 1, please: 1, plz: 1, bhi: 1, mein: 1, me: 1, i: 1, have: 1, got: 1, bought: 1, kharida: 1, liya: 1, laya: 1, more: 1,
                 'का': 1, 'की': 1, 'के': 1, 'है': 1, 'हैं': 1, 'भी': 1, 'लगभग': 1 };

  function numToken(tok) {
    if (/^\d+(\.\d+)?$/.test(tok)) return parseFloat(tok);
    var m = /^(\d+)?([¼½¾⅓⅔⅛])$/.exec(tok);
    if (m) return (m[1] ? parseInt(m[1], 10) : 0) + GLYPH[m[2]];
    m = /^(\d+)\/(\d+)$/.exec(tok);
    if (m && +m[2]) return +m[1] / +m[2];
    if (Object.prototype.hasOwnProperty.call(NUMW, tok)) return NUMW[tok];
    return null;
  }

  // ------------------------------------------------------------------ text -> tokens
  var DEVA_DIGITS = '०१२३४५६७८९';
  function foldDeva(s) { return String(s || '').replace(/\u093C/g, '').replace(/\u0901/g, '\u0902').normalize('NFC'); }
  function prep(text) {
    var s = String(text || '').normalize('NFC').toLowerCase();
    s = s.replace(/[०-९]/g, function (d) { return String(DEVA_DIGITS.indexOf(d)); });
    s = foldDeva(s);
    s = s.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');                    // 1,000 g
    s = s.replace(/(\d)\s*(?:\.|point)\s*(\d)/g, '$1.$2');             // "1 point 5"
    // "one and a half", "2 and half": a number, not two items
    s = s.replace(/(^|[\s,])([a-z]+|\d+) (?:and|aur|&) (?:a )?half\b/g, function (all, pre, n) {
      var v = numToken(n); return v === null ? all : pre + String(v + 0.5);
    });
    s = s.replace(/(\d)\s*-\s*(\d+)\/(\d+)/g, '$1 $2/$3');             // 1-1/2
    s = s.replace(/(\d)([¼½¾⅓⅔⅛])/g, '$1$2');
    s = s.replace(/(\d)(?=[a-z\u0900-\u097f])/g, '$1 ');                 // 300gm, 1kg, 12ande
    s = s.replace(/([a-z\u0900-\u097f])(?=\d)/g, '$1 ');                 // gobi1kg
    s = s.replace(/([¼½¾⅓⅔⅛])(?=[a-z\u0900-\u097f])/g, '$1 ');
    return s;
  }
  /** Split on commas, semicolons, new lines, "and", "aur", "और", "&", "+", "।". */
  function chunks(text) {
    return prep(text).split(/[,;\n\r।|+]+|\s(?:and|aur|or|n|&|और|तथा|फिर|then|plus)\s/g)
      .map(function (c) { return c.replace(/(?:\.(?!\d)|(?<!\d)\.|[!?:"“”()\[\]])+/g, ' ').replace(/\s+/g, ' ').trim(); })
      .filter(Boolean);
  }

  // ------------------------------------------------------------------ chunk -> items
  /** Read a quantity starting at toks[i]: "1", "1 1/2", "aadha", "sawa do", "do paav", "a" (before a unit). */
  function readQty(toks, i) {
    var t = toks[i], v = null, j = i, unit = null;
    if (SAWA[t] !== undefined || PAUNE[t] !== undefined) {
      var mod = SAWA[t] !== undefined ? SAWA[t] : PAUNE[t], nx = toks[i + 1] !== undefined ? numToken(toks[i + 1]) : null;
      if (nx !== null && nx >= 1) { v = nx + mod; j = i + 2; }
      else { v = 1 + mod; j = i + 1; }                                  // "sawa kilo" = 1¼ kg
    } else if ((t === 'a' || t === 'an') && toks[i + 1] !== undefined && (UNIT_OF[toks[i + 1]] || PAAV[toks[i + 1]] !== undefined)) {
      v = 1; j = i + 1;
    } else {
      v = numToken(t);
      if (v === null) return null;
      j = i + 1;
      var fr = toks[j] !== undefined ? /^(\d+)\/(\d+)$/.exec(toks[j]) || /^[¼½¾⅓⅔⅛]$/.exec(toks[j]) : null;
      if (fr && /^\d+$/.test(t)) { v += numToken(toks[j]); j++; }    // 1 1/2, 1 ½
      if ((t === 'half' || t === 'aadha' || t === 'adha') && (toks[j] === 'a' || toks[j] === 'an')) j++;   // half a kilo
      if (toks[j] !== undefined && MULT[toks[j]]) { v *= MULT[toks[j]]; j++; }                            // dhai sau = 250
    }
    // paav (a quarter kilo) as a unit: "paav paneer", "do paav tamatar", "paav kilo". "4 pav" at the end is bread.
    if (toks[j] !== undefined && PAAV[toks[j]] !== undefined && toks[j + 1] !== undefined) {
      j++;
      if (toks[j] === 'kilo' || toks[j] === 'kg' || toks[j] === 'किलो') j++;
      return { qty: v * 250, unit: 'g', next: j };
    }
    if (toks[j] !== undefined && UNIT_OF[toks[j]]) { unit = UNIT_OF[toks[j]]; j++; }
    else if (toks[j] === 'clove' || toks[j] === 'cloves') {
      // "4 cloves garlic" is a unit; "4 cloves" alone is the spice
      if (toks[j + 1] !== undefined) { unit = 'cloves'; j++; }
    }
    return { qty: v, unit: unit, next: j };
  }
  function paavStart(toks, i) { return PAAV[toks[i]] !== undefined && toks[i + 1] !== undefined; }

  function chunkItems(chunk) {
    var toks = chunk.split(' ').filter(function (w) { return w && !FILLER[w]; });
    var out = [], cur = null;
    function fresh() { return { words: [], qty: null, unit: null, hasQty: false, done: false }; }
    function flush() { if (cur && (cur.words.length || cur.hasQty)) out.push(cur); cur = null; }
    var i = 0;
    while (i < toks.length) {
      var q = paavStart(toks, i) && (!cur || !cur.hasQty) ? { qty: 250, unit: 'g', next: i + 1 + ((toks[i + 1] === 'kilo' || toks[i + 1] === 'kg') ? 1 : 0) } : readQty(toks, i);
      if (q) {
        if (cur && cur.words.length && !cur.hasQty) {                   // name first: "gobi 1 kg"
          cur.qty = q.qty; cur.unit = q.unit; cur.hasQty = true; cur.done = true;
        } else {
          flush(); cur = fresh();
          cur.qty = q.qty; cur.unit = q.unit; cur.hasQty = true;
        }
        i = q.next;
        continue;
      }
      if (!cur || cur.done) { flush(); cur = fresh(); }
      cur.words.push(toks[i]);
      i++;
    }
    flush();
    return out;
  }

  // ------------------------------------------------------------------ names -> ingredient keys
  function lev(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  var ADJ = /^(fresh|desi|organic|big|small|large|medium|whole|chopped|sliced|loose|packet|pack|good|best|new|full|cream|amul|mother|dairy|local|red|white|hari|taaza|taza|ताज़ा|ताजा)$/;
  function keysOf(data) { return (data && data.keys) || {}; }
  /** Name -> {key, choices}. choices (when the word means several things) lists keys; key may be null (must pick). */
  function matchName(name, data) {
    var k = kd(data), keys = keysOf(data), alias = {}, hiMap = (data && data.hi) || {};
    var n = foldDeva(String(name || '').toLowerCase()).replace(/\s+/g, ' ').trim();
    if (!n) return { key: null, choices: null };
    var amb = k.ambiguous || {};
    if (Object.prototype.hasOwnProperty.call(amb, n) && n.charAt(0) !== '_') {
      var choices = amb[n].slice(1).filter(function (x) { return keys[x] !== undefined; });
      var def = amb[n][0] && keys[amb[n][0]] !== undefined ? amb[n][0] : null;
      if (choices.length > 1) return { key: def, choices: choices };
      if (choices.length === 1) return { key: choices[0], choices: null };
    }
    Object.keys((data && data.alias) || {}).forEach(function (a) { alias[a] = data.alias[a]; });
    Object.keys(k.aliases || {}).forEach(function (a) { if (a.charAt(0) !== '_' && keys[k.aliases[a]] !== undefined) alias[foldDeva(a)] = k.aliases[a]; });
    if (alias[n]) return { key: alias[n], choices: null };
    // Hindi labels from the catalogue ("प्याज़", "मलाई / क्रीम"), nukta-folded.
    if (/[\u0900-\u097f]/.test(n)) {
      for (var hk in hiMap) {
        var parts = foldDeva(hiMap[hk]).split(/\s*\/\s*/);
        if (parts.indexOf(n) !== -1) return { key: hk, choices: null };
      }
    }
    // The pantry's matcher, but stricter about typos: a kitchen list is full of brand names ("maggi" is not "malai").
    var tryKey = function (s) {
      var key = s ? C.matchKey(s, keys, hiMap, alias) : null;
      if (!key || /[\u0900-\u097f]/.test(s)) return key;
      var forms = [key].concat(Object.keys(alias).filter(function (a) { return alias[a] === key; }));
      var close = forms.some(function (f) { return f === s || f.indexOf(s) !== -1 || s.indexOf(f) !== -1 || lev(s, f) <= (s.length >= 7 ? 2 : 1); });
      return close ? key : null;
    };
    var key = tryKey(n);
    if (!key) {
      var words = n.split(' '), plain = words.filter(function (w) { return !ADJ.test(w); });
      key = tryKey(plain.join(' ')) || (plain.length > 1 ? tryKey(plain[plain.length - 1]) || tryKey(plain[0]) : null);
      if (!key && plain.length === 1 && Object.prototype.hasOwnProperty.call(amb, plain[0])) return matchName(plain[0], data);
    }
    return { key: key || null, choices: null };
  }

  /** Display name for a key in English / Hindi. */
  function label(key, data, lang) {
    if (lang === 'hi' && data && data.hi && data.hi[key]) return data.hi[key];
    return key;
  }

  /**
   * Parse a typed or spoken stock list into preview rows:
   * {raw, name, key, choices, qty (number|null), unit ('g','kg','ml','l','pcs','packet','bunch','tbsp','tsp','cup'), known}
   * known=false: no recipe uses it (kept as a custom item). qty null: "have some" (no amount said).
   */
  function parse(text, data) {
    var rows = [];
    chunks(text).forEach(function (c) {
      chunkItems(c).forEach(function (it) {
        var name = it.words.join(' ').trim();
        var unit = it.unit, qty = it.hasQty ? it.qty : null;
        if (!name) { rows.push({ raw: c, name: '', key: null, choices: null, qty: qty, unit: unit || 'pcs', known: false, error: 'noname' }); return; }
        if (unit === 'dozen') { qty = qty * 12; unit = 'pcs'; }
        if (unit === 'cloves') {                                       // "4 cloves garlic": count the cloves as pieces of garlic
          var gq = convert(qty, 'cloves', 'g', 'garlic', data); qty = gq === null ? qty : gq; unit = gq === null ? 'pcs' : 'g';
        }
        if (!unit) unit = 'pcs';
        var m = matchName(name, data);
        rows.push({ raw: c, name: name, key: m.key, choices: m.choices, qty: qty === null ? null : r3(qty), unit: unit,
                    known: !!m.key || !!m.choices });
      });
    });
    return rows;
  }

  // ------------------------------------------------------------------ store
  var KEY = 'rasoi.kitchen.v1', LOG_KEY = 'rasoi.kitchen.log.v1', MAX_LOG = 60, MAX_ITEMS = 400;
  function memStorage() { var m = {}; return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } }; }
  var uid = 0;
  function newId() { uid++; return 'k' + Date.now().toString(36) + uid.toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function today(now) { return (now ? new Date(now) : new Date()).toISOString(); }

  /** Clean one stored item (import, old data): unknown fields dropped, numbers checked, strings capped. */
  function cleanItem(x) {
    if (!x || typeof x !== 'object') return null;
    var key = typeof x.key === 'string' ? x.key.slice(0, 60) : '', name = typeof x.name === 'string' ? x.name.slice(0, 60) : key;
    if (!key && !name) return null;
    if (!key) key = 'custom:' + name.toLowerCase();
    var unit = STORE_UNITS.indexOf(x.unit) !== -1 ? x.unit : 'pcs';
    var qty = num(x.qty) ? Math.max(0, x.qty) : null;
    var low = x.low && typeof x.low === 'object' && num(x.low.qty) && x.low.qty >= 0 && STORE_UNITS.indexOf(x.low.unit) !== -1 ? { qty: x.low.qty, unit: x.low.unit } : null;
    var out = { id: typeof x.id === 'string' && /^[a-z0-9]{1,40}$/i.test(x.id) ? x.id : newId(), key: key, name: name || key, qty: qty, unit: unit, low: low,
             updated: typeof x.updated === 'string' && !isNaN(Date.parse(x.updated)) ? x.updated : today() };
    // v3.4: where it is kept and when to use it by (optional; old data has neither)
    if (LOCS.indexOf(x.loc) !== -1) out.loc = x.loc;
    if (typeof x.expires === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.expires)) out.expires = x.expires;
    return out;
  }
  var LOCS = ['fridge', 'freezer', 'pantry'];
  /** Days from now until it.expires (negative = past), or null. */
  function daysLeft(it, now) {
    if (!it || !it.expires) return null;
    var d0 = new Date(now || Date.now()); d0.setHours(0, 0, 0, 0);
    var d1 = new Date(it.expires + 'T00:00:00');
    return Math.round((d1 - d0) / 864e5);
  }
  /** Items to use soon: expiring within `days` (default 2) or already past, with some left; soonest first. */
  function useSoon(items, now, days) {
    days = days === undefined ? 2 : days;
    return (items || []).filter(function (it) { var d = daysLeft(it, now); return d !== null && d <= days && !(num(it.qty) && it.qty <= 0); })
      .sort(function (a, b) { return daysLeft(a, now) - daysLeft(b, now); });
  }
  /** Recipes (api index rows) that use the most of these keys, then the most popular: [{r, uses: [keys]}]. */
  function recipesFor(keys, recipes, limit) {
    var want = {}; (keys || []).forEach(function (k) { want[k] = 1; });
    var out = [];
    (recipes || []).forEach(function (r) {
      var uses = [];
      (r.ing || []).forEach(function (row) { if (want[row[5]] && uses.indexOf(row[5]) === -1) uses.push(row[5]); });
      if (uses.length) out.push({ r: r, uses: uses });
    });
    out.sort(function (a, b) { return (b.uses.length - a.uses.length) || ((b.r.pop || 0) - (a.r.pop || 0)); });
    return out.slice(0, limit || 4);
  }

  function createStore(storage) {
    storage = storage || (function () { try { return localStorage; } catch (e) { return memStorage(); } })();
    function read(k, fb) { try { var v = JSON.parse(storage.getItem(k)); return v === null || v === undefined ? fb : v; } catch (e) { return fb; } }
    function write(k, v) { try { storage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    var EV_KEY = 'rasoi.kitchen.events.v1', MAX_EV = 60;
    var S = {
      /** History of every change (add, edit, delete, cook, undo, import, clear). The newest one keeps a snapshot
          of the stock before it, so "Undo last change" can put it back. */
      events: function () { var l = read(EV_KEY, []); return Array.isArray(l) ? l : []; },
      track: function (kind, names, prev, now) {
        var ev = S.events(), at = today(now), head = ev[0];
        names = (names || []).map(function (n) { return String(n).slice(0, 60); }).slice(0, 12);
        // +/- taps on one item within a minute are one "edit"
        if (head && kind === 'edit' && head.kind === 'edit' && !head.undone && head.names.join() === names.join() && Date.parse(at) - Date.parse(head.at) < 60000) { head.at = at; }
        else {
          ev.forEach(function (e) { delete e.prev; });
          ev.unshift({ id: newId(), at: at, kind: kind, names: names, prev: prev ? prev.items : null });
        }
        write(EV_KEY, ev.slice(0, MAX_EV));
      },
      undoLast: function (now) {
        var ev = S.events(), head = ev[0];
        if (!head || head.undone || !Array.isArray(head.prev)) return null;
        var d = S.data(); d.items = head.prev.map(cleanItem).filter(Boolean);
        write(KEY, d); S.changed();
        head.undone = true; delete head.prev;
        ev.unshift({ id: newId(), at: today(now), kind: 'undo', names: head.names, prev: null });
        write(EV_KEY, ev.slice(0, MAX_EV));
        return head;
      },
      data: function () {
        var d = read(KEY, null);
        if (!d || !Array.isArray(d.items)) d = { items: [], basics: true };
        d.items = d.items.map(cleanItem).filter(Boolean);
        if (d.basics === undefined) d.basics = true;
        return d;
      },
      save: function (d) { d.items = d.items.slice(0, MAX_ITEMS); var ok = write(KEY, d); S.changed(); return ok; },
      items: function () { return S.data().items; },
      get: function (id) { return S.items().filter(function (x) { return x.id === id; })[0] || null; },
      count: function () { return S.items().length; },
      basics: function () { return S.data().basics !== false; },
      setBasics: function (on) { var d = S.data(); d.basics = !!on; S.save(d); },
      update: function (id, patch, now) {
        var prev = S.data(), d = S.data(), it = d.items.filter(function (x) { return x.id === id; })[0];
        if (!it) return null;
        Object.keys(patch).forEach(function (k) { if (['qty', 'unit', 'low', 'name', 'key', 'loc', 'expires'].indexOf(k) !== -1) it[k] = patch[k]; });
        if (patch.loc === '' || patch.loc === null) delete it.loc;
        if (patch.expires === '' || patch.expires === null) delete it.expires;
        S.track('edit', [it.name], prev, now);
        if (num(it.qty)) { it.qty = Math.max(0, it.qty); var t = tidy(it.qty, it.unit); it.qty = t.qty; it.unit = t.unit; }
        it.updated = today(now);
        var c = cleanItem(it); Object.keys(c).forEach(function (k) { it[k] = c[k]; });
        S.save(d); return it;
      },
      remove: function (id) { var d = S.data(), gone = d.items.filter(function (x) { return x.id === id; }); if (!gone.length) return; S.track('delete', gone.map(function (x) { return x.name; }), S.data()); d.items = d.items.filter(function (x) { return x.id !== id; }); S.save(d); },
      /** Bulk: patch or delete several items as ONE history entry. */
      bulk: function (ids, patch, now) {
        var prev = S.data(), d = S.data(), names = [];
        d.items = d.items.filter(function (it) {
          if (ids.indexOf(it.id) === -1) return true;
          names.push(it.name);
          if (patch === 'delete') return false;
          Object.keys(patch).forEach(function (k) { if (['qty', 'loc', 'expires'].indexOf(k) !== -1) it[k] = patch[k]; });
          it.updated = today(now);
          return true;
        });
        if (!names.length) return 0;
        S.track(patch === 'delete' ? 'delete' : 'edit', names, prev, now);
        S.save(d); return names.length;
      },
      clear: function () { S.track('clear', [], S.data()); S.save({ items: [], basics: S.basics() }); write(LOG_KEY, []); },
      /** Add preview rows (after the cook confirmed them). Returns the touched items. */
      add: function (rows, data, now, opts) {
        var prev = S.data(), d = S.data(), touched = [];
        (rows || []).forEach(function (row) {
          if (!row || (!row.key && !row.name)) return;
          var r = { key: row.key || ('custom:' + String(row.name).toLowerCase().trim()), name: row.key || String(row.name).trim(), qty: num(row.qty) ? row.qty : null, unit: STORE_UNITS.indexOf(row.unit) !== -1 ? row.unit : 'pcs',
                    loc: row.loc, expires: typeof row.expires === 'string' && /^\d{4}-\d\d-\d\d$/.test(row.expires) ? row.expires : '', low: row.low || null };
          var it = mergeInto(d.items, r, data, now);
          if (touched.indexOf(it) === -1) touched.push(it);
        });
        if (touched.length) S.track(opts && opts.source === 'scan' ? 'scan' : 'add', touched.map(function (x) { return x.name; }), prev, now);
        S.save(d);
        return touched;
      },
      replaceAll: function (items) { S.track('import', [], S.data()); var d = S.data(); d.items = (items || []).map(cleanItem).filter(Boolean); S.save(d); return d.items.length; },
      log: function () { var l = read(LOG_KEY, []); return Array.isArray(l) ? l : []; },
      saveLog: function (l) { write(LOG_KEY, l.slice(0, MAX_LOG)); },
      changed: function () {}
    };
    return S;
  }

  /** Merge one {key, name, qty, unit} into items (mutates). Same key in a convertible unit adds up; otherwise a new line. */
  function mergeInto(items, r, data, now) {
    var same = items.filter(function (x) { return x.key === r.key; });
    var target = null, add = null;
    for (var i = 0; i < same.length; i++) {
      if (!num(r.qty)) { target = same[i]; add = null; break; }
      if (!num(same[i].qty)) { target = same[i]; add = 'set'; break; }
      var c = convert(r.qty, r.unit, same[i].unit, r.key, data);
      if (c !== null) { target = same[i]; add = c; break; }
    }
    if (!target) {
      var t0 = tidy(r.qty, r.unit);
      target = { id: newId(), key: r.key, name: r.name || r.key, qty: num(r.qty) ? t0.qty : null, unit: t0.unit || 'pcs', low: r.low && num(r.low.qty) ? { qty: r.low.qty, unit: r.low.unit } : null, updated: today(now) };
      if (LOCS.indexOf(r.loc) !== -1) target.loc = r.loc;
      if (r.expires) target.expires = r.expires;
      items.push(target);
      return target;
    }
    var wasEmpty = !num(target.qty) || target.qty <= 0;
    if (!target.loc && LOCS.indexOf(r.loc) !== -1) target.loc = r.loc;
    // Fresh stock on top of old: keep the EARLIER date (the old stock still goes first), unless it had run out.
    if (r.expires && (!target.expires || wasEmpty || r.expires < target.expires)) target.expires = r.expires;
    if (!target.low && r.low && num(r.low.qty)) target.low = { qty: r.low.qty, unit: r.low.unit };
    if (add === 'set') { target.qty = r.qty; target.unit = r.unit; }
    else if (num(add)) target.qty = target.qty + add;
    if (num(target.qty)) { var t = tidy(target.qty, target.unit); target.qty = t.qty; target.unit = t.unit; }
    target.updated = today(now);
    return target;
  }

  /** Is the item at or under its low-stock mark (or empty)? */
  function isLow(it, data) {
    if (!it) return false;
    if (num(it.qty) && it.qty <= 0) return true;
    if (!it.low || !num(it.qty)) return false;
    var lim = convert(it.low.qty, it.low.unit, it.unit, it.key, data);
    return lim !== null && it.qty <= lim + 1e-9;
  }

  /** +/- step for an item's unit. */
  function step(unit, qty) {
    if (unit === 'g' || unit === 'ml') return qty >= 1000 ? 100 : 50;
    if (unit === 'kg' || unit === 'l') return 0.25;
    return 1;
  }

  // ------------------------------------------------------------------ cooking: plan, apply, undo
  function ingFromRow(row) { return { id: row[0], name: row[1], qty: row[2], unit: row[3] || '', search: row[4], key: row[5] }; }

  /**
   * What cooking a recipe takes out of the kitchen. ings: [{id, name, qty, unit, key}], base/servings: the scaler.
   * opts.basics: staples you don't track count as there (not missing).
   * Each line: {ing, key, name, need: {qty, unit}|null, itemId, unit, amount, want, have, short, status, on, note}
   *   status: ok | short (some, not enough) | missing (not in the kitchen) | assumed (untracked basic) |
   *           skip ("to taste", no default) | default (a documented "to taste" amount) | nounit (units don't relate) | unknown (stock with no amount)
   */
  function plan(ings, base, servings, items, data, opts) {
    opts = opts || {};
    var k = kd(data), staples = {}, left = {}, lines = [];
    (data && data.staples || []).forEach(function (s) { staples[s] = 1; });
    (items || []).forEach(function (it) { left[it.id] = it.qty; });
    var f = base > 0 && servings > 0 ? servings / base : 1;
    (ings || []).forEach(function (ing) {
      var key = ing.key;
      if (!key || key === 'water') return;
      var need = null, isDefault = false;
      if (num(ing.qty)) need = { qty: ing.qty * f, unit: unitName(ing.unit || '') };
      else if (k.to_taste && Array.isArray(k.to_taste[key])) { need = { qty: k.to_taste[key][0] * f, unit: k.to_taste[key][1] }; isDefault = true; }
      var line = { ing: ing, key: key, name: ing.name, need: need, itemId: null, unit: null, amount: 0, want: null, have: null, short: 0, status: 'ok', on: false, isDefault: isDefault };
      var stock = (items || []).filter(function (it) { return it.key === key; });
      if (!stock.length) {
        line.status = opts.basics && staples[key] ? 'assumed' : (need ? 'missing' : 'skip');
        lines.push(line); return;
      }
      if (!need) { line.status = 'skip'; line.itemId = stock[0].id; line.unit = stock[0].unit; line.have = left[stock[0].id]; lines.push(line); return; }
      // the stock line whose unit relates, most left first
      var best = null, want = null;
      stock.forEach(function (it) {
        if (!num(left[it.id])) return;
        var c = convert(need.qty, need.unit, it.unit, key, data);
        if (c !== null && (best === null || left[it.id] > left[best.id])) { best = it; want = c; }
      });
      if (!best) {
        var anyAmount = stock.filter(function (it) { return num(left[it.id]); })[0];
        line.itemId = (anyAmount || stock[0]).id; line.unit = (anyAmount || stock[0]).unit; line.have = left[line.itemId];
        line.status = anyAmount ? 'nounit' : 'unknown';
        lines.push(line); return;
      }
      var have = left[best.id], take = Math.min(want, have);
      line.itemId = best.id; line.unit = best.unit; line.have = have; line.want = want;
      line.amount = roundFor(take, best.unit); line.short = want - have > 1e-9 ? roundFor(want - have, best.unit) : 0;
      line.status = line.short > 0 ? (have > 0 ? 'short' : 'missing') : (isDefault ? 'default' : 'ok');
      line.on = line.amount > 0;
      left[best.id] = Math.max(0, have - take);
      lines.push(line);
    });
    return lines;
  }
  function roundFor(x, unit) { return unit === 'g' || unit === 'ml' ? Math.round(x * 10) / 10 : Math.round(x * 1e4) / 1e4; }

  /** Lines missing from the kitchen (to buy): not there, or not enough. */
  function shortfalls(lines) { return (lines || []).filter(function (l) { return l.status === 'missing' || l.status === 'short'; }); }

  /** Recipe readiness for cards and the finder: {missing: n, tracked: n, canCook}. */
  function status(ings, base, servings, items, data, opts) {
    var lines = plan(ings, base, servings, items, data, opts);
    var miss = shortfalls(lines), tracked = lines.filter(function (l) { return l.status !== 'assumed' && l.status !== 'skip' && l.status !== 'missing'; }).length;
    return { lines: lines, missing: miss.length, missingLines: miss, tracked: tracked, canCook: miss.length === 0 && tracked > 0 };
  }

  /**
   * Take the ticked lines out of the store; never below zero. lines: plan() output, the cook may have edited amount/on.
   * meta: {recipeId, slug, title, servings}. Returns the log entry ({id, at, lines:[{itemId,key,name,amount,unit,before}], short}).
   */
  function apply(store, lines, meta, now) {
    var d = store.data(), byId = {}, done = [];
    if (store.track) store.track('cook', [String((meta && meta.title) || '')], store.data(), now);
    d.items.forEach(function (it) { byId[it.id] = it; });
    (lines || []).forEach(function (l) {
      if (!l.on || !l.itemId || !num(l.amount) || l.amount <= 0) return;
      var it = byId[l.itemId];
      if (!it || !num(it.qty)) return;
      var amt = Math.min(l.amount, it.qty), before = { qty: it.qty, unit: it.unit };
      it.qty = Math.max(0, it.qty - amt);
      var t = tidy(it.qty, it.unit); it.qty = t.qty; it.unit = t.unit;
      it.updated = today(now);
      done.push({ itemId: it.id, key: it.key, name: it.name, amount: roundFor(amt, before.unit), unit: before.unit, before: before });
    });
    store.save(d);
    meta = meta || {};
    var entry = { id: newId(), at: today(now), recipeId: Number(meta.recipeId) || 0, slug: String(meta.slug || '').slice(0, 120), title: String(meta.title || '').slice(0, 120),
                  servings: Number(meta.servings) || 0, lines: done,
                  short: shortfalls(lines).map(function (l) { return { name: l.name, key: l.key, qty: l.short || (l.need ? r3(l.need.qty) : null), unit: l.short ? l.unit : (l.need ? l.need.unit : '') }; }),
                  undone: false };
    var log = store.log(); log.unshift(entry); store.saveLog(log);
    return entry;
  }

  /** Put back what a log entry took out (into the same item, converted if its unit changed, or a re-created item). */
  function undo(store, entryId, data, now) {
    var log = store.log(), e = log.filter(function (x) { return x.id === entryId; })[0];
    if (!e || e.undone) return false;
    var d = store.data();
    (e.lines || []).forEach(function (l) {
      var it = d.items.filter(function (x) { return x.id === l.itemId; })[0];
      if (it && num(it.qty)) {
        var back = convert(l.amount, l.unit, it.unit, it.key, data);
        if (back === null) { it.qty = l.before.qty; it.unit = l.before.unit; } else it.qty += back;
        var t = tidy(it.qty, it.unit); it.qty = t.qty; it.unit = t.unit; it.updated = today(now);
      } else if (!it) {
        var t2 = tidy(l.amount, l.unit);
        d.items.push({ id: l.itemId, key: l.key, name: l.name, qty: t2.qty, unit: t2.unit, low: null, updated: today(now) });
      }
    });
    store.save(d);
    e.undone = true; store.saveLog(log);
    return true;
  }

  // ------------------------------------------------------------------ backup
  function exportJson(store) {
    // v3.4: the profile travels with the kitchen (one backup file for the device)
    var prof = C && C.Profile ? C.Profile.get() : null;
    return JSON.stringify({ app: 'rasoi', kind: 'kitchen', version: 2, exported: today(), items: store.items(), log: store.log(), profile: prof }, null, 2);
  }
  /**
   * v3.7 planner: the week's shopping list with what the Kitchen already has taken off. Meals are taken in day
   * order and each one uses up stock, so stock is never counted twice. A line the Kitchen covers is left off; a line
   * it covers in part ("short") asks for the rest in the Kitchen's unit; anything missing keeps the recipe's amount.
   * Untracked basics (salt, oil…) count as there when opts.basics is on, as everywhere else in the Kitchen.
   * Returns { items: planner list items (C.planToListItems shape), covered: [keys taken off] }.
   */
  function weekList(planData, byId, items, data, opts) {
    opts = opts || {};
    var stock = (items || []).map(function (it) { return { id: it.id, key: it.key, name: it.name, qty: it.qty, unit: it.unit }; });
    var out = [], covered = [];
    Object.keys((planData && planData.slots) || {}).sort().forEach(function (slot) {
      (planData.slots[slot] || []).forEach(function (entry, n) {
        var r = byId[entry.id];
        if (!r) return;
        var rows = {}; (r.ing || []).forEach(function (row) { rows[row[0]] = row; });
        var lines = plan((r.ing || []).map(ingFromRow), r.servings, entry.servings, stock, data, { basics: opts.basics });
        lines.forEach(function (l) {
          if (l.on && l.itemId && num(l.amount)) stock.forEach(function (it) { if (it.id === l.itemId && num(it.qty)) it.qty = Math.max(0, it.qty - l.amount); });
          var row = rows[l.ing.id];
          if (!row) return;
          var base = { id: 'p:' + slot + ':' + n + ':' + row[0], recipeId: r.id, recipeTitle: r.title, recipeHi: r.hi || null, recipeSlug: r.slug, recipeUrl: r.url,
                       name: row[1], hi: row[7] || null, key: row[5], search: row[4], servings: entry.servings, entry: slot + ':' + n };
          if (l.status === 'missing' || (l.status === 'skip' && !l.itemId)) {
            var sc = C.scaleIngredient(row[2], row[3], row[1], r.servings, entry.servings);
            base.qty = sc.qty; base.unit = sc.unit; out.push(base);
          } else if (l.status === 'short') {
            base.qty = l.short; base.unit = l.unit === 'pcs' ? '' : l.unit; out.push(base);
            if (covered.indexOf(l.key) === -1) covered.push(l.key);
          } else if (l.status !== 'assumed') {
            if (covered.indexOf(l.key) === -1) covered.push(l.key);
          }
        });
      });
    });
    return { items: out, covered: covered };
  }

  /** Validate a backup; returns {items, log} or throws. */
  function parseBackup(text) {
    var j = JSON.parse(text);
    var items = Array.isArray(j) ? j : (j && Array.isArray(j.items) ? j.items : null);
    if (!items) throw new Error('not a Rasoi kitchen backup');
    items = items.slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean);
    var log = j && Array.isArray(j.log) ? j.log.filter(function (e) { return e && typeof e.id === 'string' && Array.isArray(e.lines); }).slice(0, MAX_LOG) : [];
    var profile = j && j.profile && typeof j.profile === 'object' && C && C.Profile ? C.Profile.clean(j.profile) : null;
    return { items: items, log: log, profile: profile };
  }

  return { parse: parse, chunks: chunks, matchName: matchName, label: label, convert: convert, unitGrams: unitGrams, tidy: tidy, amountText: amountText,
           unitName: unitName, STORE_UNITS: STORE_UNITS, createStore: createStore, memStorage: memStorage, mergeInto: mergeInto, isLow: isLow, step: step,
           plan: plan, status: status, shortfalls: shortfalls, apply: apply, undo: undo, ingFromRow: ingFromRow, exportJson: exportJson, parseBackup: parseBackup,
           cleanItem: cleanItem, foldDeva: foldDeva, weekList: weekList, daysLeft: daysLeft, useSoon: useSoon, recipesFor: recipesFor, LOCS: LOCS };
});
